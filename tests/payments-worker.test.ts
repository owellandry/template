import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { PaymentApiError } from "@/domain/payment/contract";
import { handleRequest } from "../worker/index";
import { buildCheckoutForm } from "../worker/payments-api";
import { cardOrder, fakeShopBackend, paymentsEnv, signStripe, stripeEvent } from "./helpers/payments-fakes";
import { CLOCK_START, FakeKv, makeDeps, request } from "./helpers/worker-fakes";

const now = Math.floor(CLOCK_START / 1000);
const BODY = {
  orderNumber: "CL-1001",
  email: " ANA@example.com ",
  successUrl: "https://tienda.example/gracias/CL-1001?pago=ok",
  cancelUrl: "https://tienda.example/gracias/CL-1001?pago=cancelado",
};

function checkout(body: object = BODY) {
  return request("/api/payments/checkout-session", { body });
}

function webhook(payload: string, header: string) {
  return request("/api/payments/webhook", {
    method: "POST",
    body: payload,
    headers: { "content-type": "application/json", "stripe-signature": header },
  });
}

async function errorOf(response: Response): Promise<PaymentApiError> {
  return (await response.json()) as PaymentApiError;
}

describe("pagos: config", () => {
  it("sin claves responde enabled:false sin fallar; con claves, true", async () => {
    const off = await handleRequest(request("/api/payments/config"), {}, makeDeps());
    assert.equal(off.status, 200);
    assert.deepEqual(await off.json(), { enabled: false });
    const on = await handleRequest(request("/api/payments/config"), paymentsEnv(), makeDeps());
    assert.deepEqual(await on.json(), { enabled: true });
  });

  it("la ruta antigua /status ya no existe", async () => {
    const response = await handleRequest(request("/api/payments/status"), {}, makeDeps());
    assert.equal(response.status, 404);
  });
});

describe("pagos: checkout-session", () => {
  it("queda desactivado sin claves con el error del contrato", async () => {
    const response = await handleRequest(checkout(), {}, makeDeps());
    assert.equal(response.status, 503);
    assert.equal((await errorOf(response)).error, "stripe_disabled");
  });

  it("cobra el total del pedido en una línea, no importes del cliente", async () => {
    const shop = fakeShopBackend([cardOrder()]);
    const response = await handleRequest(checkout({ ...BODY, amount: 1 }), paymentsEnv(), makeDeps({ fetch: shop.fetch }));
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { url: "https://checkout.stripe.com/c/pay/cs_1", sessionId: "cs_1" });
    const stripeCall = shop.calls.find((call) => call.url.includes("api.stripe.com"));
    assert.equal(stripeCall?.headers.authorization, "Bearer sk_test_1");
    const form = shop.stripeSessions[0]?.form as URLSearchParams;
    assert.equal(form.get("line_items[0][price_data][unit_amount]"), "2990");
    assert.equal(form.get("line_items[0][quantity]"), "1");
    assert.equal(form.get("line_items[1][quantity]"), null);
    assert.equal(form.get("line_items[0][price_data][currency]"), "eur");
    assert.equal(form.get("client_reference_id"), "CL-1001");
    assert.equal(form.get("metadata[order_number]"), "CL-1001");
    assert.equal(form.get("customer_email"), "ana@example.com");
    assert.equal(form.get("success_url"), BODY.successUrl);
    assert.equal(Number(form.get("expires_at")) - now, 31 * 60);
    // La service role se usa solo contra Supabase, nunca contra Stripe.
    assert.ok(!(stripeCall?.body ?? "").includes("service"));
  });

  it("no confirma si el pedido existe cuando el correo no coincide", async () => {
    const shop = fakeShopBackend([cardOrder()]);
    const wrong = await handleRequest(checkout({ ...BODY, email: "otra@example.com" }), paymentsEnv(), makeDeps({ fetch: shop.fetch }));
    const missing = await handleRequest(checkout({ ...BODY, orderNumber: "CL-9999" }), paymentsEnv(), makeDeps({ fetch: shop.fetch }));
    assert.equal(wrong.status, 404);
    assert.equal(missing.status, 404);
    assert.deepEqual(await errorOf(wrong), await errorOf(missing));
  });

  it("rechaza pedidos pagados, que no son de tarjeta, y peticiones mal formadas", async () => {
    for (const order of [cardOrder({ status: "pagado" }), cardOrder({ payment_method: "transferencia" })]) {
      const shop = fakeShopBackend([order]);
      const response = await handleRequest(checkout(), paymentsEnv(), makeDeps({ fetch: shop.fetch }));
      assert.equal(response.status, 409);
      assert.equal((await errorOf(response)).error, "order_not_payable");
    }
    const shop = fakeShopBackend([cardOrder()]);
    for (const bad of [{ orderNumber: "x y", email: "a@b.c", successUrl: "https://tienda.example/a", cancelUrl: "https://tienda.example/b" }, { email: "x" }]) {
      const response = await handleRequest(checkout(bad), paymentsEnv(), makeDeps({ fetch: shop.fetch }));
      assert.equal(response.status, 400);
      assert.equal((await errorOf(response)).error, "invalid_request");
    }
  });

  it("rechaza URLs de retorno de otro dominio, y acepta PUBLIC_URL", async () => {
    const shop = fakeShopBackend([cardOrder()]);
    const evil = await handleRequest(
      checkout({ ...BODY, successUrl: "https://malo.example/gracias" }),
      paymentsEnv(),
      makeDeps({ fetch: shop.fetch }),
    );
    assert.equal(evil.status, 400);
    assert.equal(shop.stripeSessions.length, 0);
    const env = { ...paymentsEnv(), PUBLIC_URL: "https://www.mitienda.com" };
    const okUrl = await handleRequest(
      checkout({ ...BODY, successUrl: "https://www.mitienda.com/gracias/CL-1001?pago=ok" }),
      env,
      makeDeps({ fetch: shop.fetch }),
    );
    assert.equal(okUrl.status, 200);
  });

  it("responde provider_error si Stripe falla", async () => {
    const shop = fakeShopBackend([cardOrder()], { stripeStatus: 500 });
    const response = await handleRequest(checkout(), paymentsEnv(), makeDeps({ fetch: shop.fetch }));
    assert.equal(response.status, 502);
    assert.equal((await errorOf(response)).error, "provider_error");
  });

  it("al reintentar expira la sesión anterior y su evento expired no libera el pedido", async () => {
    const kv = new FakeKv();
    const shop = fakeShopBackend([cardOrder()]);
    const deps = makeDeps({ fetch: shop.fetch });
    await handleRequest(checkout(), paymentsEnv(kv), deps);
    deps.clock.ms += 120_000;
    await handleRequest(checkout(), paymentsEnv(kv), deps);
    assert.deepEqual(shop.expired, ["cs_1"]);
    const payload = stripeEvent("evt_old", "checkout.session.expired", { sessionId: "cs_1", status: "unpaid" });
    const response = await handleRequest(webhook(payload, signStripe(payload, now + 120)), paymentsEnv(kv), deps);
    assert.equal(((await response.json()) as { applied: boolean }).applied, false);
    assert.equal(shop.orders[0]?.status, "nuevo");
  });

  it("limita las peticiones con el error del contrato", async () => {
    const shop = fakeShopBackend([cardOrder()]);
    const deps = makeDeps({ fetch: shop.fetch });
    let last = 200;
    let lastBody: PaymentApiError | null = null;
    for (let index = 0; index < 25; index += 1) {
      const response = await handleRequest(checkout(), paymentsEnv(), deps);
      last = response.status;
      if (last === 429) {
        lastBody = await errorOf(response);
        break;
      }
    }
    assert.equal(last, 429);
    assert.equal(lastBody?.error, "rate_limited");
    assert.ok(lastBody?.message);
  });

  it("buildCheckoutForm usa el total como única línea", () => {
    const form = new URLSearchParams(
      buildCheckoutForm(cardOrder({ total_cents: 1234 }), "eur", { success: "https://x/ok", cancel: "https://x/no" }, 99),
    );
    assert.equal(form.get("line_items[0][price_data][unit_amount]"), "1234");
    assert.equal(form.get("line_items[0][price_data][product_data][name]"), "Pedido CL-1001");
    assert.equal(form.get("expires_at"), "99");
  });
});

describe("pagos: webhook", () => {
  it("marca el pedido con mark_order_paid y es idempotente", async () => {
    const shop = fakeShopBackend([cardOrder()]);
    const env = paymentsEnv();
    const payload = stripeEvent("evt_ok", "checkout.session.completed", {});
    const first = await handleRequest(webhook(payload, signStripe(payload, now)), env, makeDeps({ fetch: shop.fetch }));
    assert.deepEqual(await first.json(), { received: true, applied: true });
    assert.equal(shop.orders[0]?.status, "pagado");
    assert.equal(shop.orders[0]?.payment_ref, "pi_1");
    const rpcCalls = shop.calls.filter((call) => call.url.endsWith("/rpc/mark_order_paid"));
    assert.deepEqual(JSON.parse(rpcCalls[0]?.body ?? "{}"), { p_number: "CL-1001", p_payment_ref: "pi_1", p_amount_cents: 2990 });
    assert.equal(rpcCalls[0]?.headers.authorization, "Bearer service");

    const again = await handleRequest(webhook(payload, signStripe(payload, now)), env, makeDeps({ fetch: shop.fetch }));
    assert.equal(((await again.json()) as { duplicate?: boolean }).duplicate, true);
    assert.equal(shop.calls.filter((call) => call.url.endsWith("/rpc/mark_order_paid")).length, 1);
  });

  it("async_payment_succeeded también marca; completed sin cobrar espera", async () => {
    const shop = fakeShopBackend([cardOrder()]);
    const unpaid = stripeEvent("e1", "checkout.session.completed", { status: "unpaid" });
    const waiting = await handleRequest(webhook(unpaid, signStripe(unpaid, now)), paymentsEnv(), makeDeps({ fetch: shop.fetch }));
    assert.equal(((await waiting.json()) as { applied: boolean }).applied, false);
    assert.equal(shop.orders[0]?.status, "nuevo");
    const later = stripeEvent("e2", "checkout.session.async_payment_succeeded", {});
    const done = await handleRequest(webhook(later, signStripe(later, now)), paymentsEnv(), makeDeps({ fetch: shop.fetch }));
    assert.equal(((await done.json()) as { applied: boolean }).applied, true);
    assert.equal(shop.orders[0]?.status, "pagado");
  });

  it("rechaza firma incorrecta o caducada sin tocar nada", async () => {
    const shop = fakeShopBackend([cardOrder()]);
    const payload = stripeEvent("evt_bad", "checkout.session.completed", {});
    const wrong = await handleRequest(webhook(payload, signStripe(payload, now, "otro")), paymentsEnv(), makeDeps({ fetch: shop.fetch }));
    const old = await handleRequest(webhook(payload, signStripe(payload, now - 1000)), paymentsEnv(), makeDeps({ fetch: shop.fetch }));
    assert.equal(wrong.status, 400);
    assert.equal(old.status, 400);
    assert.equal(shop.calls.length, 0);
  });

  it("no marca si el importe no coincide: 200, sin reintento, con aviso", async () => {
    const shop = fakeShopBackend([cardOrder()]);
    const captured: string[] = [];
    const deps = makeDeps({ fetch: shop.fetch, reporter: { capture: async (error) => void captured.push((error as Error).message) } });
    const payload = stripeEvent("evt_amount", "checkout.session.completed", { amount: 100 });
    const response = await handleRequest(webhook(payload, signStripe(payload, now)), paymentsEnv(), deps);
    assert.equal(response.status, 200);
    assert.equal(((await response.json()) as { applied: boolean }).applied, false);
    assert.equal(shop.orders[0]?.status, "nuevo");
    assert.equal(captured.length, 1);
  });

  it("expired y async_payment_failed liberan el pedido con release_unpaid_order", async () => {
    for (const type of ["checkout.session.expired", "checkout.session.async_payment_failed"]) {
      const shop = fakeShopBackend([cardOrder()]);
      const payload = stripeEvent(`evt_${type}`, type, { status: "unpaid" });
      const response = await handleRequest(webhook(payload, signStripe(payload, now)), paymentsEnv(), makeDeps({ fetch: shop.fetch }));
      assert.deepEqual(await response.json(), { received: true, applied: true });
      assert.equal(shop.orders[0]?.status, "cancelado");
    }
  });

  it("un pedido ya pagado no se cancela por una sesión caducada", async () => {
    const shop = fakeShopBackend([cardOrder({ status: "pagado" })]);
    const payload = stripeEvent("evt_exp", "checkout.session.expired", {});
    const response = await handleRequest(webhook(payload, signStripe(payload, now)), paymentsEnv(), makeDeps({ fetch: shop.fetch }));
    assert.equal(((await response.json()) as { applied: boolean }).applied, false);
    assert.equal(shop.orders[0]?.status, "pagado");
  });

  it("ignora eventos que no son de pago y pedidos desconocidos", async () => {
    const shop = fakeShopBackend([cardOrder()]);
    const other = stripeEvent("e1", "charge.refunded", {});
    const unknown = stripeEvent("e2", "checkout.session.completed", { number: "CL-0000" });
    for (const payload of [other, unknown]) {
      const response = await handleRequest(webhook(payload, signStripe(payload, now)), paymentsEnv(), makeDeps({ fetch: shop.fetch }));
      assert.equal(response.status, 200);
      assert.equal(((await response.json()) as { applied: boolean }).applied, false);
    }
    assert.equal(shop.orders[0]?.status, "nuevo");
  });

  it("si Supabase falla responde 5xx para que Stripe reintente", async () => {
    const shop = fakeShopBackend([cardOrder()]);
    const { fetch } = { fetch: (async () => new Response("boom", { status: 500 })) as typeof globalThis.fetch };
    void shop;
    const payload = stripeEvent("evt_5xx", "checkout.session.completed", {});
    const response = await handleRequest(webhook(payload, signStripe(payload, now)), paymentsEnv(), makeDeps({ fetch }));
    assert.equal(response.status, 500);
  });
});
