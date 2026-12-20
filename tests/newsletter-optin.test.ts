import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createSupabaseNewsletterRepository } from "@/infrastructure/newsletter/supabase-newsletter-repository";
import { renderNewsletterConfirmEmail } from "../worker/email-templates";
import type { Env } from "../worker/env";
import { handleRequest } from "../worker/index";
import { fakeFetch, FakeKv, makeDeps, request } from "./helpers/worker-fakes";

const TOKEN = "a".repeat(32);
type Row = { email: string; token: string; confirmed: boolean };

/** Supabase falso con las reglas de las RPC `newsletter_*` del esquema. */
function backend(rows: Row[] = []) {
  return fakeFetch((call) => {
    const rpc = call.url.match(/\/rest\/v1\/rpc\/(\w+)$/)?.[1];
    if (!rpc) return undefined;
    const args = JSON.parse(call.body) as { p_email?: string; p_token?: string };
    if (rpc === "newsletter_subscribe") {
      let row = rows.find((entry) => entry.email === args.p_email);
      if (!row) {
        row = { email: args.p_email as string, token: TOKEN, confirmed: false };
        rows.push(row);
      }
      return { body: { status: row.confirmed ? "confirmed" : "pending", token: row.token } };
    }
    const row = rows.find((entry) => entry.token === args.p_token);
    if (rpc === "newsletter_confirm") {
      if (row) row.confirmed = true;
      return { body: Boolean(row) };
    }
    if (rpc === "newsletter_unsubscribe") {
      if (row) rows.splice(rows.indexOf(row), 1);
      return { body: Boolean(row) };
    }
    return undefined;
  });
}

function env(extra: Partial<Env> = {}): Env {
  return {
    SETUP_KV: new FakeKv(),
    SUPABASE_URL: "https://abc.supabase.co",
    SUPABASE_ANON_KEY: "anon",
    SUPABASE_SERVICE_ROLE_KEY: "service",
    PUBLIC_URL: "https://tienda.example",
    ...extra,
  };
}

const subscribe = (body: object) => request("/api/newsletter/subscribe", { body });

describe("newsletter: doble opt-in en el Worker", () => {
  it("crea el alta pendiente y envía el correo de confirmación con los dos enlaces", async () => {
    const rows: Row[] = [];
    const { fetch, calls } = backend(rows);
    const lines: string[] = [];
    const response = await handleRequest(
      subscribe({ email: " Ana@Correo.es ", consent: true }),
      env({ DEV_MODE: "true" }),
      makeDeps({ fetch, logSink: (line) => lines.push(line) }),
    );
    assert.equal(response.status, 202);
    assert.deepEqual(await response.json(), { status: "pending" });
    assert.deepEqual(rows, [{ email: "ana@correo.es", token: TOKEN, confirmed: false }]);
    assert.equal(calls[0]?.headers.authorization, "Bearer service");
    const mail = lines.find((line) => line.includes('"event":"email"')) ?? "";
    assert.match(mail, /Confirma tu correo/);
    assert.match(mail, /\/api\/newsletter\/confirm\?token=a{32}/);
  });

  it("envía por Resend con el enlace absoluto de PUBLIC_URL", async () => {
    const { fetch, calls } = fakeFetch((call) => (call.url.includes("api.resend.com") ? { body: { id: "em_1" } } : undefined));
    const inner = backend();
    const combined = (async (input: RequestInfo | URL, init?: RequestInit) =>
      String(input).includes("api.resend.com") ? fetch(input, init) : inner.fetch(input, init)) as typeof globalThis.fetch;
    const response = await handleRequest(
      subscribe({ email: "ana@correo.es", consent: true }),
      env({ RESEND_API_KEY: "re_1", MAIL_FROM: "Tienda <hola@tienda.example>" }),
      makeDeps({ fetch: combined }),
    );
    assert.equal(response.status, 202);
    const sent = JSON.parse(calls[0]?.body ?? "{}") as { to: string[]; text: string };
    assert.deepEqual(sent.to, ["ana@correo.es"]);
    assert.match(sent.text, new RegExp(`https://tienda\\.example/api/newsletter/confirm\\?token=${TOKEN}`));
    assert.match(sent.text, /api\/newsletter\/unsubscribe\?token=/);
  });

  it("no reenvía el correo de confirmación en menos de 10 minutos y no revela si ya está confirmado", async () => {
    const rows: Row[] = [{ email: "ya@correo.es", token: "b".repeat(32), confirmed: true }];
    const { fetch } = backend(rows);
    const lines: string[] = [];
    const shared = env({ DEV_MODE: "true" });
    const deps = makeDeps({ fetch, logSink: (line) => lines.push(line) });
    const confirmed = await handleRequest(subscribe({ email: "ya@correo.es", consent: true }), shared, deps);
    assert.deepEqual(await confirmed.json(), { status: "pending" });
    assert.equal(lines.filter((line) => line.includes('"event":"email"')).length, 0);
    await handleRequest(subscribe({ email: "nuevo@correo.es", consent: true }), shared, deps);
    await handleRequest(subscribe({ email: "nuevo@correo.es", consent: true }), shared, deps);
    assert.equal(lines.filter((line) => line.includes('"event":"email"')).length, 1);
  });

  it("valida correo y consentimiento, y se desactiva sin service role", async () => {
    const { fetch, calls } = backend();
    const deps = makeDeps({ fetch });
    const noConsent = await handleRequest(subscribe({ email: "a@b.es", consent: false }), env(), deps);
    assert.equal(noConsent.status, 400);
    const bad = await handleRequest(subscribe({ email: "nada", consent: true }), env(), deps);
    assert.equal(bad.status, 400);
    assert.equal(calls.length, 0);
    const off = await handleRequest(subscribe({ email: "a@b.es", consent: true }), { PUBLIC_URL: "https://x.example" }, deps);
    assert.equal(off.status, 503);
    assert.equal(((await off.json()) as { error: string }).error, "newsletter_disabled");
  });

  it("si el proveedor de correo falla, responde 502 con mensaje", async () => {
    const inner = backend();
    const failing = (async (input: RequestInfo | URL, init?: RequestInit) =>
      String(input).includes("api.resend.com") ? new Response("no", { status: 500 }) : inner.fetch(input, init)) as typeof globalThis.fetch;
    const response = await handleRequest(
      subscribe({ email: "a@b.es", consent: true }),
      env({ RESEND_API_KEY: "re_1", MAIL_FROM: "x@y.es" }),
      makeDeps({ fetch: failing }),
    );
    assert.equal(response.status, 502);
    assert.ok(((await response.json()) as { message: string }).message);
  });

  it("limita las peticiones", async () => {
    const { fetch } = backend();
    const deps = makeDeps({ fetch });
    let last = 0;
    for (let index = 0; index < 15; index += 1) {
      last = (await handleRequest(subscribe({ email: `a${index}@b.es`, consent: true }), env({ DEV_MODE: "true" }), deps)).status;
    }
    assert.equal(last, 429);
  });

  it("confirm y unsubscribe redirigen a la tienda según el resultado", async () => {
    const rows: Row[] = [{ email: "a@b.es", token: TOKEN, confirmed: false }];
    const { fetch } = backend(rows);
    const deps = makeDeps({ fetch });
    const ok = await handleRequest(request(`/api/newsletter/confirm?token=${TOKEN}`), env(), deps);
    assert.equal(ok.status, 302);
    assert.equal(ok.headers.get("location"), "https://tienda.example/boletin/confirmado");
    assert.equal(rows[0]?.confirmed, true);
    const unknown = await handleRequest(request(`/api/newsletter/confirm?token=${"c".repeat(32)}`), env(), deps);
    assert.equal(unknown.headers.get("location"), "https://tienda.example/boletin/error");
    const malformed = await handleRequest(request("/api/newsletter/confirm?token=../x"), env(), deps);
    assert.equal(malformed.headers.get("location"), "https://tienda.example/boletin/error");
    const bye = await handleRequest(request(`/api/newsletter/unsubscribe?token=${TOKEN}`), env(), deps);
    assert.equal(bye.headers.get("location"), "https://tienda.example/boletin/baja");
    assert.equal(rows.length, 0);
  });
});

describe("newsletter: plantilla y adaptador del cliente", () => {
  const brand = { name: "Casa <Lote>", supportEmail: "hola@x.es", siteUrl: "https://t.example" };

  it("la plantilla escapa HTML y rechaza URLs que no son http(s)", () => {
    const mail = renderNewsletterConfirmEmail(brand, "https://t.example/c?token=1&x=2", "https://t.example/u?token=1");
    assert.match(mail.html, /Casa &lt;Lote&gt;/);
    assert.match(mail.html, /token=1&amp;x=2/);
    assert.match(mail.text, /Si no fuiste tú/);
    assert.throws(() => renderNewsletterConfirmEmail(brand, "javascript:alert(1)", ""));
  });

  it("el adaptador llama al Worker y traduce sus errores", async () => {
    const calls: Array<{ url: string; body: string }> = [];
    const ok = createSupabaseNewsletterRepository(async (url, init) => {
      calls.push({ url, body: String(init?.body) });
      return new Response(JSON.stringify({ status: "pending" }), { status: 202 });
    });
    assert.deepEqual(await ok.subscribe({ email: " A@B.es ", consent: true }), { status: "pending" });
    assert.equal(calls[0]?.url, "/api/newsletter/subscribe");
    assert.deepEqual(JSON.parse(calls[0]?.body ?? ""), { email: "a@b.es", consent: true });

    const disabled = createSupabaseNewsletterRepository(
      async () => new Response(JSON.stringify({ error: "newsletter_disabled", message: "El boletín no está disponible ahora mismo." }), { status: 503 }),
    );
    await assert.rejects(disabled.subscribe({ email: "a@b.es", consent: true }), /no está disponible/);
    const offline = createSupabaseNewsletterRepository(async () => {
      throw new Error("sin red");
    });
    await assert.rejects(offline.subscribe({ email: "a@b.es", consent: true }), /No hemos podido apuntarte/);
    await assert.rejects(offline.subscribe({ email: "a@b.es", consent: false }), /casilla/);
  });
});
