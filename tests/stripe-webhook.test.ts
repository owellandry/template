import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { describe, it } from "node:test";
import type { Env } from "../worker/env";
import { handleRequest } from "../worker/index";
import { parseSignatureHeader, verifyStripeSignature } from "../worker/stripe";
import { buildCheckoutForm } from "../worker/payments-api";
import { CLOCK_START, fakeFetch, FakeKv, makeDeps, ORDER_ID, request } from "./helpers/worker-fakes";

const SECRET = "whsec_test_secret";
const T = 1_700_000_000;
const BODY = '{"id":"evt_1"}';
// Calculado fuera del código bajo prueba: HMAC-SHA256("1700000000." + cuerpo) con la clave anterior.
const VECTOR = "248a374f50f943a28b0f6ab50faf9a7e7e29b710fa26df9fb1618b9bf8ea9c9a";

function sign(payload: string, secret: string, t: number): string {
  return `t=${t},v1=${createHmac("sha256", secret).update(`${t}.${payload}`).digest("hex")}`;
}

describe("stripe: firma del webhook", () => {
  it("acepta el vector conocido", async () => {
    assert.equal(await verifyStripeSignature(BODY, `t=${T},v1=${VECTOR}`, SECRET, T), true);
  });

  it("rechaza cuerpo alterado, secreto distinto, cabecera rota o ausente", async () => {
    const header = `t=${T},v1=${VECTOR}`;
    assert.equal(await verifyStripeSignature(`${BODY} `, header, SECRET, T), false);
    assert.equal(await verifyStripeSignature(BODY, header, "otro", T), false);
    assert.equal(await verifyStripeSignature(BODY, "basura", SECRET, T), false);
    assert.equal(await verifyStripeSignature(BODY, null, SECRET, T), false);
    assert.equal(await verifyStripeSignature(BODY, `t=${T},v1=00`, SECRET, T), false);
  });

  it("aplica la tolerancia de tiempo (anti repetición)", async () => {
    const header = `t=${T},v1=${VECTOR}`;
    assert.equal(await verifyStripeSignature(BODY, header, SECRET, T + 299), true);
    assert.equal(await verifyStripeSignature(BODY, header, SECRET, T + 301), false);
    assert.equal(await verifyStripeSignature(BODY, header, SECRET, T - 301), false);
  });

  it("acepta varias firmas v1 (rotación de secretos)", async () => {
    assert.equal(await verifyStripeSignature(BODY, `t=${T},v1=${"0".repeat(64)},v1=${VECTOR}`, SECRET, T), true);
    assert.deepEqual(parseSignatureHeader(`t=5,v1=a,v1=b`), { timestamp: 5, signatures: ["a", "b"] });
  });
});

const ORDER = {
  id: ORDER_ID,
  number: "CL-1001",
  status: "nuevo",
  customer_email: "ana@example.com",
  shipping_cents: 490,
  total_cents: 2990,
};

function paymentsEnv(kv = new FakeKv()): Env {
  return {
    SETUP_KV: kv,
    SUPABASE_URL: "https://abc.supabase.co",
    SUPABASE_ANON_KEY: "anon",
    SUPABASE_SERVICE_ROLE_KEY: "service",
    STRIPE_SECRET_KEY: "sk_test_1",
    STRIPE_WEBHOOK_SECRET: SECRET,
  };
}

function backend(order: typeof ORDER | null, patched: string[] = []) {
  return fakeFetch((call) => {
    if (call.url.includes("/rest/v1/orders") && call.method === "GET") return { body: order ? [order] : [] };
    if (call.url.includes("/rest/v1/order_items")) {
      return { body: [{ name: "Lámpara", qty: 1, unit_price_cents: 2500 }] };
    }
    if (call.url.includes("/rest/v1/shop_settings")) return { body: [{ currency: "EUR" }] };
    if (call.url.includes("/rest/v1/orders") && call.method === "PATCH") {
      patched.push(call.url);
      return { body: [{ id: ORDER_ID }] };
    }
    if (call.url === "https://api.stripe.com/v1/checkout/sessions") {
      return { status: 200, body: { id: "cs_1", url: "https://checkout.stripe.com/c/pay/cs_1" } };
    }
    return undefined;
  });
}

describe("pagos: checkout-session", () => {
  it("queda desactivado sin claves", async () => {
    const response = await handleRequest(
      request("/api/payments/checkout-session", { body: { orderId: ORDER_ID, email: "a@b.c" } }),
      {},
      makeDeps(),
    );
    assert.equal(response.status, 503);
    assert.equal(((await response.json()) as { code: string }).code, "payments_disabled");
    const status = await handleRequest(request("/api/payments/status"), {}, makeDeps());
    assert.deepEqual(await status.json(), { enabled: false, provider: "stripe" });
  });

  it("crea la sesión con los importes del pedido, no del cliente", async () => {
    const { fetch, calls } = backend(ORDER);
    const response = await handleRequest(
      request("/api/payments/checkout-session", {
        body: { orderId: ORDER_ID, email: " ANA@example.com ", amount: 1 },
      }),
      paymentsEnv(),
      makeDeps({ fetch }),
    );
    assert.equal(response.status, 201);
    assert.equal(((await response.json()) as { url: string }).url, "https://checkout.stripe.com/c/pay/cs_1");
    const stripeCall = calls.find((call) => call.url.includes("api.stripe.com"));
    assert.ok(stripeCall);
    assert.equal(stripeCall.headers.authorization, "Bearer sk_test_1");
    const form = new URLSearchParams(stripeCall.body);
    assert.equal(form.get("line_items[0][price_data][unit_amount]"), "2500");
    assert.equal(form.get("line_items[1][price_data][unit_amount]"), "490");
    assert.equal(form.get("line_items[0][price_data][currency]"), "eur");
    assert.equal(form.get("client_reference_id"), ORDER_ID);
    assert.equal(form.get("success_url"), "https://tienda.example/gracias/CL-1001?pago=ok");
    // La service role se usa solo contra Supabase, nunca contra Stripe.
    assert.ok(!stripeCall.body.includes("service"));
  });

  it("no confirma si el pedido existe cuando el correo no coincide", async () => {
    const { fetch } = backend(ORDER);
    const response = await handleRequest(
      request("/api/payments/checkout-session", { body: { orderId: ORDER_ID, email: "otra@example.com" } }),
      paymentsEnv(),
      makeDeps({ fetch }),
    );
    assert.equal(response.status, 404);
  });

  it("rechaza pedidos ya pagados y peticiones mal formadas", async () => {
    const { fetch } = backend({ ...ORDER, status: "pagado" });
    const paid = await handleRequest(
      request("/api/payments/checkout-session", { body: { orderId: ORDER_ID, email: "ana@example.com" } }),
      paymentsEnv(),
      makeDeps({ fetch }),
    );
    assert.equal(paid.status, 409);
    const bad = await handleRequest(
      request("/api/payments/checkout-session", { body: { orderId: "no-uuid", email: "x" } }),
      paymentsEnv(),
      makeDeps({ fetch }),
    );
    assert.equal(bad.status, 400);
  });

  it("buildCheckoutForm omite la línea de envío si es gratis", () => {
    const form = new URLSearchParams(
      buildCheckoutForm({ ...ORDER, shipping_cents: 0 }, [{ name: "A", qty: 2, unit_price_cents: 100 }], "eur", {
        success: "https://x/ok",
        cancel: "https://x/no",
      }),
    );
    assert.equal(form.get("line_items[0][quantity]"), "2");
    assert.equal(form.get("line_items[1][quantity]"), null);
  });
});

function event(id: string, amount = 2990, type = "checkout.session.completed", status = "paid"): string {
  return JSON.stringify({
    id,
    type,
    data: { object: { client_reference_id: ORDER_ID, payment_status: status, amount_total: amount, currency: "eur" } },
  });
}

function webhook(payload: string, header: string) {
  return request("/api/payments/webhook", {
    method: "POST",
    body: payload,
    headers: { "content-type": "application/json", "stripe-signature": header },
  });
}

describe("pagos: webhook", () => {
  const now = Math.floor(CLOCK_START / 1000);

  it("marca el pedido como pagado y es idempotente", async () => {
    const patched: string[] = [];
    const { fetch } = backend(ORDER, patched);
    const env = paymentsEnv();
    const payload = event("evt_ok");
    const first = await handleRequest(webhook(payload, sign(payload, SECRET, now)), env, makeDeps({ fetch }));
    assert.equal(first.status, 200);
    assert.deepEqual(await first.json(), { received: true, applied: true });
    assert.equal(patched.length, 1);
    assert.match(patched[0] as string, /status=eq\.nuevo/);

    const again = await handleRequest(webhook(payload, sign(payload, SECRET, now)), env, makeDeps({ fetch }));
    assert.equal(((await again.json()) as { duplicate?: boolean }).duplicate, true);
    assert.equal(patched.length, 1);
  });

  it("rechaza firma incorrecta o caducada sin tocar la base de datos", async () => {
    const patched: string[] = [];
    const { fetch, calls } = backend(ORDER, patched);
    const payload = event("evt_bad");
    const wrong = await handleRequest(webhook(payload, sign(payload, "otro", now)), paymentsEnv(), makeDeps({ fetch }));
    assert.equal(wrong.status, 400);
    const old = await handleRequest(webhook(payload, sign(payload, SECRET, now - 1000)), paymentsEnv(), makeDeps({ fetch }));
    assert.equal(old.status, 400);
    assert.equal(calls.length, 0);
  });

  it("no marca si el importe cobrado no coincide", async () => {
    const patched: string[] = [];
    const { fetch } = backend(ORDER, patched);
    const payload = event("evt_amount", 100);
    const response = await handleRequest(webhook(payload, sign(payload, SECRET, now)), paymentsEnv(), makeDeps({ fetch }));
    assert.equal(((await response.json()) as { applied: boolean }).applied, false);
    assert.equal(patched.length, 0);
  });

  it("ignora eventos que no son de pago o sin cobrar", async () => {
    const { fetch, calls } = backend(ORDER);
    for (const payload of [event("e1", 2990, "charge.refunded"), event("e2", 2990, "checkout.session.completed", "unpaid")]) {
      const response = await handleRequest(webhook(payload, sign(payload, SECRET, now)), paymentsEnv(), makeDeps({ fetch }));
      assert.equal(((await response.json()) as { applied: boolean }).applied, false);
    }
    assert.equal(calls.filter((call) => call.method === "PATCH").length, 0);
  });
});
