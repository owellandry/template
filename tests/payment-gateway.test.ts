import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it } from "node:test";
import type { CheckoutInput } from "@/domain/checkout/checkout";
import { assertBuyer } from "@/domain/checkout/checkout";
import { enabledPaymentMethods } from "@/domain/checkout/payment-methods";
import { createFakeGateway, createStripeGateway } from "@/infrastructure/payments/stripe-gateway";
import { buyer } from "./helpers/fixtures";
import { demoEnv, order, soap } from "./helpers/demo-env";
import { installMemoryStorage, uninstallStorage } from "./helpers/memory-storage";

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

const request = {
  orderNumber: "CL-2612-1010",
  email: "ada@example.com",
  successUrl: "https://tienda.test/gracias/CL-2612-1010?pago=ok",
  cancelUrl: "https://tienda.test/gracias/CL-2612-1010?pago=cancelado",
};

describe("pasarela Stripe (cliente)", () => {
  it("está disponible solo si el Worker lo dice", async () => {
    assert.equal(await createStripeGateway(async () => json({ enabled: true })).isAvailable(), true);
    assert.equal(await createStripeGateway(async () => json({ enabled: false })).isAvailable(), false);
    assert.equal(await createStripeGateway(async () => json({}, 503)).isAvailable(), false);
    assert.equal(
      await createStripeGateway(async () => {
        throw new Error("sin red");
      }).isAvailable(),
      false,
    );
  });

  it("pide la sesión al endpoint del contrato", async () => {
    const calls: { url: string; init?: RequestInit }[] = [];
    const gateway = createStripeGateway(async (url, init) => {
      calls.push({ url, init });
      return json({ url: "https://checkout.stripe.test/c/pay/cs_1", sessionId: "cs_1" });
    });
    const session = await gateway.createCheckoutSession(request);
    assert.equal(session.url, "https://checkout.stripe.test/c/pay/cs_1");
    assert.equal(calls[0].url, "/api/payments/checkout-session");
    assert.equal(calls[0].init?.method, "POST");
    assert.deepEqual(JSON.parse(String(calls[0].init?.body)), request);
  });

  it("no manda nunca importes: el Worker los lee del pedido", async () => {
    let sent = "";
    await createStripeGateway(async (_url, init) => {
      sent = String(init?.body);
      return json({ url: "https://x.test", sessionId: "cs" });
    }).createCheckoutSession(request);
    assert.deepEqual(Object.keys(JSON.parse(sent)).sort(), ["cancelUrl", "email", "orderNumber", "successUrl"]);
  });

  it("traduce los errores del Worker", async () => {
    const down = createStripeGateway(async () => json({ error: "stripe_disabled", message: "Sin Stripe." }, 503));
    await assert.rejects(down.createCheckoutSession(request), /Sin Stripe/);
    const odd = createStripeGateway(async () => json({ nada: true }));
    await assert.rejects(odd.createCheckoutSession(request), /inesperado/);
    const offline = createStripeGateway(async () => {
      throw new Error("sin red");
    });
    await assert.rejects(offline.createCheckoutSession(request), /No pude conectar/);
  });

  it("el doble de pruebas registra las peticiones", async () => {
    const fake = createFakeGateway({ available: true });
    assert.equal(await fake.isAvailable(), true);
    await fake.createCheckoutSession(request);
    assert.equal(fake.requests.length, 1);
    assert.equal(await createFakeGateway().isAvailable(), false);
  });
});

describe("tarjeta como método de pago", () => {
  it("no aparece si no se activa", () => {
    const settings = { transferEnabled: true, cashOnDeliveryEnabled: true };
    assert.deepEqual(enabledPaymentMethods(settings), ["transferencia", "contra_entrega"]);
    assert.deepEqual(enabledPaymentMethods(settings, { cardEnabled: true }), [
      "transferencia",
      "contra_entrega",
      "tarjeta",
    ]);
  });

  it("los datos de compra aceptan tarjeta", () => {
    assert.equal(assertBuyer(buyer({ paymentMethod: "tarjeta" }) as CheckoutInput).paymentMethod, "tarjeta");
  });

  describe("pedido demo", () => {
    beforeEach(() => installMemoryStorage());
    afterEach(uninstallStorage);

    it("rechaza tarjeta mientras no esté activada y la acepta después", async () => {
      const env = demoEnv();
      const items = [{ productId: soap.id, qty: 1 }];
      await assert.rejects(env.orders.place(order(items, { paymentMethod: "tarjeta" })), /no está disponible/);
      const settings = await env.settings.load();
      await env.settings.save({ ...settings, cardEnabled: true });
      const placed = await env.orders.place(order(items, { paymentMethod: "tarjeta" }));
      assert.equal(placed.paymentMethod, "tarjeta");
      assert.equal(placed.status, "nuevo");
    });
  });
});
