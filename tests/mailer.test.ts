import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { deliverOrderEmail, handleEmailQueue, parseOrderEvent } from "../worker/emails-api";
import type { Env } from "../worker/env";
import { handleRequest } from "../worker/index";
import { createConsoleMailer, createResendMailer, mailerFor, type Email, type Mailer } from "../worker/mailer";
import { fakeFetch, FakeKv, FakeQueue, makeDeps, ORDER_ID, request } from "./helpers/worker-fakes";

const EMAIL: Email = { to: "ana@example.com", subject: "Hola", html: "<p>Hola</p>", text: "Hola" };

describe("emails: Mailer", () => {
  it("Resend: llama a su API con clave y cuerpo correctos", async () => {
    const { fetch, calls } = fakeFetch(() => ({ body: { id: "re_1" } }));
    const result = await createResendMailer("re_key", "Tienda <p@t.example>", fetch).send(EMAIL);
    assert.deepEqual(result, { id: "re_1" });
    assert.equal(calls[0]?.url, "https://api.resend.com/emails");
    assert.equal(calls[0]?.headers.authorization, "Bearer re_key");
    const body = JSON.parse(calls[0]?.body ?? "{}") as Record<string, unknown>;
    assert.deepEqual(body.to, ["ana@example.com"]);
    assert.equal(body.from, "Tienda <p@t.example>");
  });

  it("Resend: lanza si el proveedor rechaza", async () => {
    const { fetch } = fakeFetch(() => ({ status: 422, body: {} }));
    await assert.rejects(createResendMailer("k", "f", fetch).send(EMAIL), /422/);
  });

  it("consola: sin datos personales salvo en modo verboso", async () => {
    const lines: string[] = [];
    await createConsoleMailer({ sink: (line) => lines.push(line) }).send(EMAIL);
    await createConsoleMailer({ verbose: true, sink: (line) => lines.push(line) }).send(EMAIL);
    assert.ok(!lines[0]?.includes("ana@example.com"));
    assert.ok(lines[1]?.includes("ana@example.com"));
  });

  it("mailerFor elige Resend solo con clave y remitente", () => {
    assert.equal(mailerFor({}).name, "console");
    assert.equal(mailerFor({ RESEND_API_KEY: "k" }).name, "console");
    assert.equal(mailerFor({ RESEND_API_KEY: "k", MAIL_FROM: "a@b.c" }).name, "resend");
  });
});

describe("emails: eventos de pedido", () => {
  it("traduce el payload de un Database Webhook de Supabase", () => {
    assert.deepEqual(parseOrderEvent({ type: "INSERT", record: { id: ORDER_ID } }), {
      event: "pedido_confirmado",
      orderId: ORDER_ID,
    });
    assert.deepEqual(
      parseOrderEvent({ type: "UPDATE", record: { id: ORDER_ID, status: "en_transito" }, old_record: { status: "pagado" } }),
      { event: "pedido_enviado", orderId: ORDER_ID },
    );
    assert.equal(
      parseOrderEvent({ type: "UPDATE", record: { id: ORDER_ID, status: "pagado" }, old_record: { status: "pagado" } }),
      null,
    );
    assert.equal(parseOrderEvent({ type: "UPDATE", record: { id: ORDER_ID, status: "al_proveedor" }, old_record: {} }), null);
    assert.equal(parseOrderEvent({ type: "DELETE", record: { id: ORDER_ID } }), null);
  });

  it("acepta la llamada directa y rechaza eventos o ids inválidos", () => {
    assert.deepEqual(parseOrderEvent({ event: "pedido_entregado", orderId: ORDER_ID }), {
      event: "pedido_entregado",
      orderId: ORDER_ID,
    });
    assert.equal(parseOrderEvent({ event: "inventado", orderId: ORDER_ID }), null);
    assert.equal(parseOrderEvent({ event: "pedido_entregado", orderId: "x" }), null);
  });
});

function dbEnv(extra: Partial<Env> = {}): Env {
  return {
    SUPABASE_URL: "https://abc.supabase.co",
    SUPABASE_ANON_KEY: "anon",
    SUPABASE_SERVICE_ROLE_KEY: "service",
    EMAIL_WEBHOOK_SECRET: "compartido",
    ...extra,
  };
}

function dbFetch() {
  return fakeFetch((call) => {
    if (call.url.includes("/rest/v1/orders")) {
      return {
        body: [
          {
            id: ORDER_ID,
            number: "CL-1001",
            customer_name: "Ana Ruiz",
            customer_email: "ana@example.com",
            payment_method: "contra_entrega",
            subtotal_cents: 2500,
            shipping_cents: 490,
            total_cents: 2990,
          },
        ],
      };
    }
    if (call.url.includes("/rest/v1/order_items")) return { body: [{ name: "Lámpara", qty: 1, unit_price_cents: 2500 }] };
    if (call.url.includes("/rest/v1/shop_settings")) return { body: [{ currency: "EUR" }] };
    return undefined;
  });
}

function recordingMailer(): Mailer & { sent: Email[] } {
  const sent: Email[] = [];
  return { name: "doble", sent, send: async (email) => {
      sent.push(email);
      return {};
    },
  };
}

const AUTH = { authorization: "Bearer compartido" };

describe("emails: endpoint /api/emails/order-event", () => {
  it("queda desactivado sin secretos y exige el secreto compartido", async () => {
    const off = await handleRequest(request("/api/emails/order-event", { body: {} }), {}, makeDeps());
    assert.equal(off.status, 503);
    const denied = await handleRequest(request("/api/emails/order-event", { body: {} }), dbEnv(), makeDeps());
    assert.equal(denied.status, 401);
    const wrong = await handleRequest(
      request("/api/emails/order-event", { body: {}, headers: { authorization: "Bearer otro" } }),
      dbEnv(),
      makeDeps(),
    );
    assert.equal(wrong.status, 401);
  });

  it("ignora los eventos sin email que enviar", async () => {
    const response = await handleRequest(
      request("/api/emails/order-event", { body: { type: "DELETE" }, headers: AUTH }),
      dbEnv(),
      makeDeps(),
    );
    assert.deepEqual(await response.json(), { ok: true, ignored: true });
  });

  it("con cola: encola y responde 202; el consumidor envía y reintenta si falla", async () => {
    const queue = new FakeQueue();
    const env = dbEnv({ EMAIL_QUEUE: queue, SETUP_KV: new FakeKv() });
    const response = await handleRequest(
      request("/api/emails/order-event", {
        body: { type: "INSERT", record: { id: ORDER_ID } },
        headers: { "x-webhook-secret": "compartido" },
      }),
      env,
      makeDeps({ fetch: dbFetch().fetch }),
    );
    assert.equal(response.status, 202);
    assert.equal(queue.sent.length, 1);

    const acked: string[] = [];
    const retried: string[] = [];
    const message = (id: string, body: unknown) => ({
      body,
      ack: () => void acked.push(id),
      retry: () => void retried.push(id),
    });
    const failing = fakeFetch(() => ({ status: 500 }));
    await handleEmailQueue({ messages: [message("m1", queue.sent[0]), message("m2", { raro: true })] }, env, failing.fetch, () => {});
    assert.deepEqual(acked, ["m2"]);
    assert.deepEqual(retried, ["m1"]);
    await handleEmailQueue({ messages: [message("m3", queue.sent[0])] }, env, dbFetch().fetch, () => {});
    assert.ok(acked.includes("m3"));
  });

  it("sin cola: envía directo, una sola vez por evento y pedido", async () => {
    const kv = new FakeKv();
    const env = dbEnv({ SETUP_KV: kv });
    const mailer = recordingMailer();
    const { fetch } = dbFetch();
    const options = { mailer, fallbackUrl: "https://tienda.example" };
    const req = { event: "pedido_confirmado", orderId: ORDER_ID } as const;
    assert.equal(await deliverOrderEmail(env, fetch, req, options), "sent");
    assert.equal(await deliverOrderEmail(env, fetch, req, options), "duplicate");
    assert.equal(mailer.sent.length, 1);
    assert.equal(mailer.sent[0]?.to, "ana@example.com");
    assert.match(mailer.sent[0]?.subject ?? "", /CL-1001/);
  });

  it("el endpoint sin cola usa el mailer de consola y responde 200", async () => {
    const response = await handleRequest(
      request("/api/emails/order-event", {
        body: { event: "pago_recibido", orderId: ORDER_ID },
        headers: AUTH,
      }),
      dbEnv({ DEV_MODE: "true" }),
      makeDeps({ fetch: dbFetch().fetch }),
    );
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { ok: true, result: "sent" });
  });

  it("pedido inexistente y sin service role", async () => {
    const empty = fakeFetch(() => ({ body: [] }));
    assert.equal(
      await deliverOrderEmail(dbEnv(), empty.fetch, { event: "pedido_confirmado", orderId: ORDER_ID }, { fallbackUrl: "https://x" }),
      "not_found",
    );
    assert.equal(
      await deliverOrderEmail({}, empty.fetch, { event: "pedido_confirmado", orderId: ORDER_ID }, { fallbackUrl: "https://x" }),
      "disabled",
    );
  });
});
