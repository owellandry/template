import { fail, json, readJsonBody, sameOrigin } from "./http";
import type { RouteContext } from "./router";
import { verifyStripeSignature } from "./stripe";
import { serviceClient, type SupabaseRest } from "./supabase";

const STRIPE_API = "https://api.stripe.com/v1";

type OrderRow = {
  id: string;
  number: string;
  status: string;
  customer_email: string;
  shipping_cents: number;
  total_cents: number;
};
type ItemRow = { name: string; qty: number; unit_price_cents: number };

export function paymentsEnabled(env: RouteContext["env"]): boolean {
  return Boolean(env.STRIPE_SECRET_KEY && env.STRIPE_WEBHOOK_SECRET && env.SUPABASE_SERVICE_ROLE_KEY);
}

const DISABLED = () => fail(503, "El pago con tarjeta no está activado.", {}, "payments_disabled");

/** GET /api/payments/status: el cliente lo usa para mostrar (o no) el pago con tarjeta. */
export function paymentsStatus(ctx: RouteContext): Response {
  return json({ enabled: paymentsEnabled(ctx.env), provider: "stripe" });
}

async function currencyOf(db: SupabaseRest): Promise<string> {
  const rows = await db.select<{ currency: string }>("shop_settings", "select=currency&limit=1");
  return (rows[0]?.currency ?? "EUR").toLowerCase();
}

/** Cuerpo `application/x-www-form-urlencoded` anidado al estilo de Stripe. */
export function stripeForm(entries: Array<[string, string | number]>): string {
  return entries.map(([key, value]) => `${encodeURIComponent(key)}=${encodeURIComponent(String(value))}`).join("&");
}

export function buildCheckoutForm(
  order: OrderRow,
  items: ItemRow[],
  currency: string,
  urls: { success: string; cancel: string },
): string {
  const entries: Array<[string, string | number]> = [
    ["mode", "payment"],
    ["client_reference_id", order.id],
    ["customer_email", order.customer_email],
    ["success_url", urls.success],
    ["cancel_url", urls.cancel],
    ["metadata[order_id]", order.id],
    ["metadata[order_number]", order.number],
    ["payment_intent_data[metadata][order_id]", order.id],
  ];
  const lines = items.map((item) => ({ name: item.name, amount: item.unit_price_cents, qty: item.qty }));
  if (order.shipping_cents > 0) lines.push({ name: "Envío", amount: order.shipping_cents, qty: 1 });
  lines.forEach((line, index) => {
    entries.push(
      [`line_items[${index}][quantity]`, line.qty],
      [`line_items[${index}][price_data][currency]`, currency],
      [`line_items[${index}][price_data][unit_amount]`, line.amount],
      [`line_items[${index}][price_data][product_data][name]`, line.name],
    );
  });
  return stripeForm(entries);
}

/** POST /api/payments/checkout-session: {orderId, email} → {url}. Los importes salen del pedido, no del cliente. */
export async function createCheckoutSession(ctx: RouteContext): Promise<Response> {
  const { env, request } = ctx;
  if (!paymentsEnabled(env)) return DISABLED();
  if (!sameOrigin(request)) return fail(403, "Origen no permitido.");

  const parsed = await readJsonBody(request);
  if (!parsed.ok) return parsed.response;
  const orderId = parsed.body.orderId;
  const email = parsed.body.email;
  if (typeof orderId !== "string" || !/^[0-9a-f-]{36}$/i.test(orderId) || typeof email !== "string") {
    return fail(400, "Faltan el pedido o el correo.");
  }

  const db = await serviceClient(env, ctx.fetchFn);
  if (!db) return DISABLED();

  const orders = await db.select<OrderRow>(
    "orders",
    `select=id,number,status,customer_email,shipping_cents,total_cents&id=eq.${orderId}&limit=1`,
  );
  const order = orders[0];
  // Misma respuesta si no existe o el correo no coincide: no se confirma qué pedidos existen.
  if (!order || order.customer_email.toLowerCase() !== email.trim().toLowerCase()) {
    return fail(404, "No encontramos ese pedido.");
  }
  if (order.status !== "nuevo") return fail(409, "Este pedido ya no admite pago.", {}, "order_not_payable");

  const items = await db.select<ItemRow>("order_items", `select=name,qty,unit_price_cents&order_id=eq.${order.id}`);
  if (items.length === 0 || order.total_cents <= 0) return fail(409, "El pedido no tiene importe.");

  const base = (env.PUBLIC_URL || ctx.url.origin).replace(/\/+$/, "");
  const form = buildCheckoutForm(order, items, await currencyOf(db), {
    success: `${base}/gracias/${encodeURIComponent(order.number)}?pago=ok`,
    cancel: `${base}/pago?cancelado=1`,
  });

  const response = await ctx.fetchFn(`${STRIPE_API}/checkout/sessions`, {
    method: "POST",
    headers: {
      authorization: `Bearer ${env.STRIPE_SECRET_KEY}`,
      "content-type": "application/x-www-form-urlencoded",
      "idempotency-key": `checkout-${order.id}-${order.total_cents}`,
    },
    body: form,
  });
  if (!response.ok) {
    ctx.log.log("error", "stripe_session_failed", { status: response.status });
    return fail(502, "No se pudo iniciar el pago. Inténtalo de nuevo.", {}, "stripe_error");
  }
  const session = (await response.json()) as { id?: string; url?: string };
  if (!session.url) return fail(502, "No se pudo iniciar el pago. Inténtalo de nuevo.", {}, "stripe_error");
  return json({ url: session.url, sessionId: session.id }, 201);
}

type StripeEvent = {
  id: string;
  type: string;
  data: {
    object: {
      client_reference_id?: string | null;
      metadata?: Record<string, string> | null;
      payment_status?: string;
      amount_total?: number | null;
      currency?: string | null;
    };
  };
};

const PAID_EVENTS = new Set(["checkout.session.completed", "checkout.session.async_payment_succeeded"]);

/** POST /api/payments/webhook: verifica la firma, es idempotente y marca el pedido como pagado. */
export async function stripeWebhook(ctx: RouteContext): Promise<Response> {
  const { env, request } = ctx;
  if (!paymentsEnabled(env) || !env.STRIPE_WEBHOOK_SECRET) return DISABLED();

  const payload = await request.text();
  if (payload.length > 512 * 1024) return fail(413, "La petición es demasiado grande.");
  const nowSeconds = Math.floor(ctx.deps.now().getTime() / 1000);
  const valid = await verifyStripeSignature(payload, request.headers.get("stripe-signature"), env.STRIPE_WEBHOOK_SECRET, nowSeconds);
  if (!valid) {
    ctx.log.log("warn", "stripe_bad_signature");
    return fail(400, "Firma no válida.");
  }

  let event: StripeEvent;
  try {
    event = JSON.parse(payload) as StripeEvent;
  } catch {
    return fail(400, "El cuerpo no es JSON válido.");
  }
  if (!PAID_EVENTS.has(event.type)) return json({ received: true, applied: false });

  // Idempotencia: un evento ya procesado no vuelve a tocar nada (Stripe reintenta).
  const seenKey = `stripe:event:${event.id}`;
  if (env.SETUP_KV && (await env.SETUP_KV.get(seenKey))) return json({ received: true, applied: false, duplicate: true });

  const session = event.data.object;
  const orderId = session.client_reference_id || session.metadata?.order_id;
  if (session.payment_status !== "paid" || !orderId || !/^[0-9a-f-]{36}$/i.test(orderId)) {
    return json({ received: true, applied: false });
  }

  const db = await serviceClient(env, ctx.fetchFn);
  if (!db) return DISABLED();

  const orders = await db.select<OrderRow>("orders", `select=id,number,status,total_cents,customer_email,shipping_cents&id=eq.${orderId}&limit=1`);
  const order = orders[0];
  if (!order) {
    ctx.log.log("warn", "stripe_unknown_order");
    return json({ received: true, applied: false });
  }
  // El importe cobrado tiene que coincidir con el del pedido: si no, no se marca y se avisa en el log.
  if (session.amount_total !== order.total_cents) {
    ctx.log.log("error", "stripe_amount_mismatch", { orderNumber: order.number });
    await ctx.deps.reporter?.capture(new Error("Importe de Stripe distinto al del pedido"), { order: order.number });
    return json({ received: true, applied: false });
  }

  const updated = await db.patch<OrderRow>("orders", `id=eq.${order.id}&status=eq.nuevo`, { status: "pagado" });
  if (env.SETUP_KV) await env.SETUP_KV.put(seenKey, "1", { expirationTtl: 7 * 24 * 3600 });
  ctx.log.log("info", "stripe_paid", { orderNumber: order.number, changed: updated.length });
  return json({ received: true, applied: updated.length > 0 });
}
