import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createStripeGateway } from "@/infrastructure/payments/stripe-gateway";
import { handleRequest } from "../worker/index";
import { cardOrder, fakeShopBackend, paymentsEnv, signStripe, stripeEvent } from "./helpers/payments-fakes";
import { CLOCK_START, FakeKv, makeDeps } from "./helpers/worker-fakes";

/** El adaptador del cliente (`createStripeGateway`) hablando con el handler real del Worker, con Stripe y Supabase falsos. */
function wire(options: { env?: ReturnType<typeof paymentsEnv>; orders?: ReturnType<typeof cardOrder>[]; stripeStatus?: number } = {}) {
  const shop = fakeShopBackend(options.orders ?? [cardOrder()], { stripeStatus: options.stripeStatus });
  const env = options.env ?? paymentsEnv(new FakeKv());
  const deps = makeDeps({ fetch: shop.fetch });
  const gateway = createStripeGateway(async (input, init) => {
    const headers = new Headers(init?.headers);
    headers.set("cf-connecting-ip", "9.9.9.9");
    return handleRequest(new Request(`https://tienda.example${input}`, { ...init, headers }), env, deps);
  });
  return { shop, env, deps, gateway };
}

const request = {
  orderNumber: "CL-1001",
  email: "ana@example.com",
  successUrl: "https://tienda.example/gracias/CL-1001?pago=ok",
  cancelUrl: "https://tienda.example/gracias/CL-1001?pago=cancelado",
};

describe("pagos: cliente ↔ Worker", () => {
  it("isAvailable refleja si el Worker tiene claves", async () => {
    assert.equal(await wire().gateway.isAvailable(), true);
    assert.equal(await wire({ env: {} }).gateway.isAvailable(), false);
  });

  it("flujo completo: sesión, pago por webhook y pedido pagado", async () => {
    const { gateway, shop, env, deps } = wire();
    const session = await gateway.createCheckoutSession(request);
    assert.equal(session.url, "https://checkout.stripe.com/c/pay/cs_1");
    assert.equal(session.sessionId, "cs_1");
    assert.equal(shop.stripeSessions[0]?.form.get("line_items[0][price_data][unit_amount]"), "2990");

    const payload = stripeEvent("evt_flow", "checkout.session.completed", { sessionId: session.sessionId });
    const now = Math.floor(CLOCK_START / 1000);
    const hook = await handleRequest(
      new Request("https://tienda.example/api/payments/webhook", {
        method: "POST",
        body: payload,
        headers: { "content-type": "application/json", "stripe-signature": signStripe(payload, now) },
      }),
      env,
      deps,
    );
    assert.equal(hook.status, 200);
    assert.equal(shop.orders[0]?.status, "pagado");
  });

  it("el mensaje de error del Worker llega tal cual al cliente", async () => {
    await assert.rejects(
      wire().gateway.createCheckoutSession({ ...request, email: "otra@example.com" }),
      { message: "No encontramos ese pedido." },
    );
    await assert.rejects(
      wire({ orders: [cardOrder({ status: "pagado" })] }).gateway.createCheckoutSession(request),
      { message: "Este pedido ya no admite pago con tarjeta." },
    );
    await assert.rejects(wire({ env: {} }).gateway.createCheckoutSession(request), {
      message: "El pago con tarjeta no está disponible.",
    });
    await assert.rejects(wire({ stripeStatus: 500 }).gateway.createCheckoutSession(request), {
      message: "No se pudo iniciar el pago. Inténtalo de nuevo.",
    });
  });

  it("el rate limit del Worker también tiene un mensaje legible", async () => {
    const { gateway } = wire();
    let message = "";
    for (let index = 0; index < 25 && !message; index += 1) {
      try {
        await gateway.createCheckoutSession(request);
      } catch (error) {
        message = (error as Error).message;
      }
    }
    assert.match(message, /Demasiados intentos/);
  });
});
