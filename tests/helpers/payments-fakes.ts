import { createHmac } from "node:crypto";
import type { Env } from "../../worker/env";
import { fakeFetch, FakeKv, type FetchCall } from "./worker-fakes";

export const WEBHOOK_SECRET = "whsec_test_secret";

export type FakeOrder = {
  number: string;
  status: string;
  payment_method: string;
  customer_email: string;
  total_cents: number;
  payment_ref: string;
};

export function cardOrder(overrides: Partial<FakeOrder> = {}): FakeOrder {
  return {
    number: "CL-1001",
    status: "nuevo",
    payment_method: "tarjeta",
    customer_email: "ana@example.com",
    total_cents: 2990,
    payment_ref: "",
    ...overrides,
  };
}

export function paymentsEnv(kv = new FakeKv()): Env {
  return {
    SETUP_KV: kv,
    SUPABASE_URL: "https://abc.supabase.co",
    SUPABASE_ANON_KEY: "anon",
    SUPABASE_SERVICE_ROLE_KEY: "service",
    STRIPE_SECRET_KEY: "sk_test_1",
    STRIPE_WEBHOOK_SECRET: WEBHOOK_SECRET,
  };
}

export function signStripe(payload: string, t: number, secret = WEBHOOK_SECRET): string {
  return `t=${t},v1=${createHmac("sha256", secret).update(`${t}.${payload}`).digest("hex")}`;
}

export function stripeEvent(
  id: string,
  type: string,
  object: { number?: string; amount?: number; status?: string; sessionId?: string; intent?: string },
): string {
  return JSON.stringify({
    id,
    type,
    data: {
      object: {
        id: object.sessionId ?? "cs_1",
        client_reference_id: object.number ?? "CL-1001",
        payment_status: object.status ?? "paid",
        amount_total: object.amount ?? 2990,
        payment_intent: object.intent ?? "pi_1",
      },
    },
  });
}

/**
 * Supabase + Stripe falsos con estado. Las RPC replican las reglas de `supabase/schema.sql`
 * (`mark_order_paid` comprueba el importe; `release_unpaid_order` solo cancela tarjeta en `nuevo`).
 */
export function fakeShopBackend(orders: FakeOrder[], options: { stripeStatus?: number } = {}) {
  const stripeSessions: Array<{ id: string; form: URLSearchParams }> = [];
  const expired: string[] = [];
  const handler = (call: FetchCall) => {
    const rpc = call.url.match(/\/rest\/v1\/rpc\/(\w+)$/)?.[1];
    if (rpc === "mark_order_paid" || rpc === "release_unpaid_order") {
      const args = JSON.parse(call.body) as { p_number: string; p_payment_ref?: string; p_amount_cents?: number };
      const order = orders.find((row) => row.number === args.p_number);
      if (!order) return { status: 400, body: { message: "order_not_found" } };
      if (rpc === "mark_order_paid") {
        if (order.payment_method !== "tarjeta") return { status: 400, body: { message: "order_not_payable" } };
        if (args.p_amount_cents !== order.total_cents) return { status: 400, body: { message: "amount_mismatch" } };
        if (order.status === "nuevo") {
          order.status = "pagado";
          order.payment_ref = args.p_payment_ref ?? "";
        }
      } else if (order.payment_method === "tarjeta" && order.status === "nuevo") {
        order.status = "cancelado";
      }
      return { body: { number: order.number, status: order.status, payment_ref: order.payment_ref } };
    }
    if (call.url.includes("/rest/v1/orders") && call.method === "GET") {
      const number = decodeURIComponent(call.url.match(/number=eq\.([^&]+)/)?.[1] ?? "");
      return { body: orders.filter((row) => row.number === number) };
    }
    if (call.url.includes("/rest/v1/shop_settings")) return { body: [{ currency: "EUR" }] };
    if (call.url === "https://api.stripe.com/v1/checkout/sessions" && call.method === "POST") {
      if (options.stripeStatus && options.stripeStatus >= 400) return { status: options.stripeStatus, body: {} };
      const id = `cs_${stripeSessions.length + 1}`;
      stripeSessions.push({ id, form: new URLSearchParams(call.body) });
      return { body: { id, url: `https://checkout.stripe.com/c/pay/${id}` } };
    }
    const expire = call.url.match(/api\.stripe\.com\/v1\/checkout\/sessions\/([^/]+)\/expire$/);
    if (expire) {
      expired.push(expire[1] as string);
      return { body: {} };
    }
    return undefined;
  };
  const { fetch, calls } = fakeFetch(handler);
  return { fetch, calls, orders, stripeSessions, expired };
}
