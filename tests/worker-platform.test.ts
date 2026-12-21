import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { CRON_CLEANUP, CRON_REMINDERS, handleScheduled, runReminders } from "../worker/cron";
import type { Env } from "../worker/env";
import { handleRequest } from "../worker/index";
import { consoleReporter, createSentryReporter, parseSentryDsn } from "../worker/reporter";
import { buildSitemap } from "@/domain/seo/sitemap";
import { CLOCK_START, fakeFetch, FakeKv, makeDeps, ORDER_ID, request } from "./helpers/worker-fakes";

type SentryPart = {
  event_id?: string;
  type?: string;
  environment?: string;
  exception: { values: Array<{ type: string }> };
  tags: Record<string, string>;
};

describe("sitemap", () => {
  it("genera las rutas estáticas y los productos válidos, con escape", () => {
    const xml = buildSitemap("https://tienda.example/", [
      { slug: "lampara-luna", updatedAt: "2026-12-01T10:00:00Z" },
      { slug: "malo<script>" },
      { slug: "taza", updatedAt: "no-fecha" },
    ]);
    assert.ok(xml.startsWith('<?xml version="1.0" encoding="UTF-8"?>'));
    assert.ok(xml.includes("<loc>https://tienda.example/</loc>"));
    assert.ok(xml.includes("<loc>https://tienda.example/catalogo</loc>"));
    assert.ok(xml.includes("<loc>https://tienda.example/producto/lampara-luna</loc><lastmod>2026-12-01T10:00:00.000Z</lastmod>"));
    assert.ok(xml.includes("<loc>https://tienda.example/producto/taza</loc></url>"));
    assert.ok(!xml.includes("<script"));
    assert.ok(xml.includes("<loc>https://tienda.example/legal/terminos</loc>"));
  });

  it("GET /sitemap.xml lee productos activos con la clave anon", async () => {
    const { fetch, calls } = fakeFetch((call) =>
      call.url.includes("/rest/v1/products") ? { body: [{ slug: "taza", created_at: "2026-11-02T00:00:00Z" }] } : undefined,
    );
    const env: Env = { SUPABASE_URL: "https://abc.supabase.co", SUPABASE_ANON_KEY: "anon" };
    const response = await handleRequest(request("/sitemap.xml"), env, makeDeps({ fetch }));
    assert.equal(response.status, 200);
    assert.match(response.headers.get("content-type") ?? "", /application\/xml/);
    assert.match(calls[0]?.url ?? "", /active=eq\.true/);
    assert.equal(calls[0]?.headers.apikey, "anon");
    assert.ok((await response.text()).includes("/producto/taza"));
  });

  it("sin Supabase o si falla, devuelve solo las rutas estáticas", async () => {
    const plain = await (await handleRequest(request("/sitemap.xml"), {}, makeDeps())).text();
    assert.ok(plain.includes("/catalogo") && !plain.includes("/producto/"));
    const broken = fakeFetch(() => ({ status: 500 }));
    const env: Env = { SUPABASE_URL: "https://abc.supabase.co", SUPABASE_ANON_KEY: "anon", PUBLIC_URL: "https://mi.tienda" };
    const text = await (await handleRequest(request("/sitemap.xml"), env, makeDeps({ fetch: broken.fetch }))).text();
    assert.ok(text.includes("https://mi.tienda/catalogo") && !text.includes("/producto/"));
  });
});

describe("robots", () => {
  it("GET /robots.txt añade el Sitemap absoluto del dominio", async () => {
    const env: Env = { PUBLIC_URL: "https://mi.tienda/" };
    const response = await handleRequest(request("/robots.txt"), env, makeDeps());
    const text = await response.text();
    assert.match(text, /Disallow: \/admin/);
    assert.match(text, /Sitemap: https:\/\/mi\.tienda\/sitemap\.xml/);
  });
});

describe("health", () => {
  it("informa de versión, entorno y funciones activas", async () => {
    const env: Env = { SETUP_KV: new FakeKv(), APP_VERSION: "1.2.3", ENVIRONMENT: "staging", SENTRY_DSN: "https://k@o.ingest.sentry.io/1" };
    const response = await handleRequest(request("/api/health"), env, makeDeps());
    const body = (await response.json()) as {
      ok: boolean;
      version: string;
      environment: string;
      checks: unknown;
      features: Record<string, unknown>;
    };
    assert.equal(response.status, 200);
    assert.equal(body.ok, true);
    assert.equal(body.version, "1.2.3");
    assert.equal(body.environment, "staging");
    assert.deepEqual(body.checks, { kv: "ok", supabase: "off" });
    assert.equal(body.features.errorReporting, true);
    assert.equal(body.features.payments, false);
    assert.ok(!JSON.stringify(body).includes("sentry.io"));
  });

  it("devuelve 503 si KV o Supabase fallan", async () => {
    const kv = new FakeKv();
    kv.get = async () => {
      throw new Error("kv caído");
    };
    const down = await handleRequest(request("/api/health"), { SETUP_KV: kv }, makeDeps());
    assert.equal(down.status, 503);
    assert.equal(((await down.json()) as { checks: { kv: string } }).checks.kv, "error");

    const bad = fakeFetch(() => ({ status: 500 }));
    const env: Env = { SUPABASE_URL: "https://abc.supabase.co", SUPABASE_ANON_KEY: "anon" };
    const sb = await handleRequest(request("/api/health"), env, makeDeps({ fetch: bad.fetch }));
    assert.equal(sb.status, 503);
    const good = fakeFetch((call) => (call.url.endsWith("/auth/v1/health") ? { body: {} } : undefined));
    const ok = await handleRequest(request("/api/health"), env, makeDeps({ fetch: good.fetch }));
    assert.equal(((await ok.json()) as { checks: { supabase: string } }).checks.supabase, "ok");
  });
});

describe("monitorización: ErrorReporter", () => {
  it("descompone el DSN de Sentry", () => {
    assert.deepEqual(parseSentryDsn("https://abc123@o1.ingest.sentry.io/42"), {
      endpoint: "https://o1.ingest.sentry.io/api/42/envelope/",
      publicKey: "abc123",
    });
    assert.equal(parseSentryDsn("no-es-url"), null);
    assert.equal(parseSentryDsn("https://o1.ingest.sentry.io/42"), null);
  });

  it("envía un envelope por fetch con la clave y sin datos personales", async () => {
    const { fetch, calls } = fakeFetch(() => ({ body: {} }));
    const reporter = createSentryReporter("https://abc123@o1.ingest.sentry.io/42", {
      fetchFn: fetch,
      environment: "staging",
      release: "9",
      now: () => new Date(CLOCK_START),
      id: () => "ev1",
    });
    await reporter.capture(new TypeError("fallo"), { route: "/api/x" });
    assert.equal(calls[0]?.url, "https://o1.ingest.sentry.io/api/42/envelope/");
    assert.match(calls[0]?.headers["x-sentry-auth"] ?? "", /sentry_key=abc123/);
    const [header, item, payload] = (calls[0]?.body ?? "").split("\n").map((line) => JSON.parse(line) as SentryPart);
    assert.equal(header?.event_id, "ev1");
    assert.equal(item?.type, "event");
    assert.equal(payload?.environment, "staging");
    assert.equal(payload?.exception.values[0]?.type, "TypeError");
    assert.equal(payload?.tags.route, "/api/x");
  });

  it("si Sentry falla o el DSN es inválido, no rompe", async () => {
    const failing = (async () => {
      throw new Error("red");
    }) as unknown as typeof fetch;
    await createSentryReporter("https://k@o.io/1", { fetchFn: failing }).capture(new Error("x"));
    assert.equal(createSentryReporter("basura"), consoleReporter);
  });

  it("un error del router se envía a Sentry mediante el entorno", async () => {
    const { fetch, calls } = fakeFetch(() => ({ body: {} }));
    const kv = new FakeKv();
    kv.get = async () => {
      throw new Error("kv roto");
    };
    // /api/setup lee KV y lanza: el router lo convierte en 500 y lo reporta.
    const env: Env = { SETUP_KV: kv, SETUP_TOKEN: "t", SENTRY_DSN: "https://k@o1.ingest.sentry.io/7" };
    const response = await handleRequest(request("/api/setup"), env, makeDeps({ fetch }));
    assert.equal(response.status, 500);
    assert.ok(calls.some((call) => call.url.includes("/api/7/envelope/")));
  });
});

describe("cron", () => {
  const env: Env = {
    SUPABASE_URL: "https://abc.supabase.co",
    SUPABASE_ANON_KEY: "anon",
    SUPABASE_SERVICE_ROLE_KEY: "service",
  };

  it("la limpieza llama a la RPC cleanup_expired con la service role", async () => {
    const { fetch, calls } = fakeFetch((call) => (call.url.endsWith("/rpc/cleanup_expired") ? { body: { lookup_attempts: 3 } } : undefined));
    await handleScheduled(CRON_CLEANUP, env, fetch, new Date(CLOCK_START), () => {});
    assert.equal(calls.length, 1);
    assert.equal(calls[0]?.method, "POST");
    assert.equal(calls[0]?.headers.authorization, "Bearer service");
  });

  it("sin service role no hace nada", async () => {
    const { fetch, calls } = fakeFetch(() => ({ body: {} }));
    await handleScheduled(CRON_CLEANUP, { ...env, SUPABASE_SERVICE_ROLE_KEY: undefined }, fetch, new Date(CLOCK_START), () => {});
    assert.equal(calls.length, 0);
    assert.deepEqual(await runReminders({}, fetch, new Date(CLOCK_START)), { sent: 0, skipped: true });
  });

  it("el recordatorio envía un solo aviso por pedido pendiente de transferencia", async () => {
    const kv = new FakeKv();
    let ordersCalls = 0;
    const { fetch, calls } = fakeFetch((call) => {
      if (call.url.includes("/rest/v1/orders") && call.url.includes("select=id&")) {
        ordersCalls += 1;
        return { body: [{ id: ORDER_ID }] };
      }
      if (call.url.includes("/rest/v1/orders")) {
        return {
          body: [
            { id: ORDER_ID, number: "CL-9", customer_name: "Ana", customer_email: "ana@example.com", payment_method: "transferencia", subtotal_cents: 1000, shipping_cents: 0, total_cents: 1000 },
          ],
        };
      }
      if (call.url.includes("/order_items")) return { body: [{ name: "Taza", qty: 1, unit_price_cents: 1000 }] };
      if (call.url.includes("/shop_settings")) return { body: [{ currency: "EUR" }] };
      return undefined;
    });
    const full = { ...env, SETUP_KV: kv };
    const first = await runReminders(full, fetch, new Date(CLOCK_START), { logSink: () => {} });
    const second = await runReminders(full, fetch, new Date(CLOCK_START), { logSink: () => {} });
    assert.deepEqual([first.sent, second.sent], [1, 0]);
    assert.equal(ordersCalls, 2);
    const query = calls.find((call) => call.url.includes("select=id&"))?.url ?? "";
    assert.match(query, /status=eq\.nuevo/);
    assert.match(query, /payment_method=eq\.transferencia/);
    await handleScheduled(CRON_REMINDERS, full, fetch, new Date(CLOCK_START), () => {});
  });
});
