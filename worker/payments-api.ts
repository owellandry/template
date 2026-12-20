import {
  CHECKOUT_SESSION_TTL_MINUTES,
  PAYMENT_RPC_MARK_PAID,
  PAYMENT_RPC_RELEASE,
  STRIPE_PAID_EVENTS,
  STRIPE_RELEASE_EVENTS,
  type CheckoutSessionRequest,
  type CheckoutSessionResponse,
  type PaymentApiError,
  type PaymentApiErrorCode,
  type PaymentsConfigResponse,
  type WebhookResponse,
} from "../src/domain/payment/contract";
import { json, readJsonBody, sameOrigin } from "./http";
import type { RouteContext } from "./router";
import { verifyStripeSignature } from "./stripe";
import { serviceClient, SupabaseError, type SupabaseRest } from "./supabase";

const STRIPE_API = "https://api.stripe.com/v1";
const ORDER_NUMBER = /^[A-Za-z0-9-]{3,40}$/;

type OrderRow = {
  number: string;
  status: string;
  payment_method: string;
  customer_email: string;
  total_cents: number;
};

export function paymentsEnabled(env: RouteContext["env"]): boolean {
  return Boolean(env.STRIPE_SECRET_KEY && env.STRIPE_WEBHOOK_SECRET && env.SUPABASE_SERVICE_ROLE_KEY);
}

/** Error con la forma del contrato: `{ error: código, message }` (el cliente enseña `message` tal cual). */
export function paymentError(status: number, error: PaymentApiErrorCode, message: string): Response {
  const body: PaymentApiError = { error, message };
  return json(body, status);
}

const DISABLED = () => paymentError(503, "stripe_disabled", "El pago con tarjeta no está disponible.");
const PROVIDER_ERROR = () => paymentError(502, "provider_error", "No se pudo iniciar el pago. Inténtalo de nuevo.");

/** GET /api/payments/config: el cliente lo usa para mostrar (o no) el pago con tarjeta. No falla nunca. */
export function paymentsConfig(ctx: RouteContext): Response {
  const body: PaymentsConfigResponse = { enabled: paymentsEnabled(ctx.env) };
  return json(body);
}

async function currencyOf(db: SupabaseRest): Promise<string> {
  const rows = await db.select<{ currency: string }>("shop_settings", "select=currency&limit=1");
  return (rows[0]?.currency ?? "EUR").toLowerCase();
}

/** Cuerpo `application/x-www-form-urlencoded` anidado al estilo de Stripe. */
export function stripeForm(entries: Array<[string, string | number]>): string {
  return entries.map(([key, value]) => `${encodeURIComponent(key)}=${encodeURIComponent(String(value))}`).join("&");
}

/** Una sola línea por el total del pedido: el envío y el descuento ya van dentro de `total_cents`. */
export function buildCheckoutForm(
  order: Pick<OrderRow, "number" | "customer_email" | "total_cents">,
  currency: string,
  urls: { success: string; cancel: string },
  expiresAtSeconds: number,
): string {
  return stripeForm([
    ["mode", "payment"],
    ["client_reference_id", order.number],
    ["customer_email", order.customer_email],
    ["success_url", urls.success],
    ["cancel_url", urls.cancel],
    ["expires_at", expiresAtSeconds],
    ["metadata[order_number]", order.number],
    ["payment_intent_data[metadata][order_number]", order.number],
    ["line_items[0][quantity]", 1],
    ["line_items[0][price_data][currency]", currency],
    ["line_items[0][price_data][unit_amount]", order.total_cents],
    ["line_items[0][price_data][product_data][name]", `Pedido ${order.number}`],
  ]);
}

function isRequest(body: Record<string, unknown>): body is CheckoutSessionRequest {
  return ["orderNumber", "email", "successUrl", "cancelUrl"].every((key) => typeof body[key] === "string");
}

/** Las URLs de retorno solo pueden ser de la propia tienda: así nadie usa el endpoint para redirigir fuera. */
function allowedReturnUrl(value: string, ctx: RouteContext): boolean {
  let target: URL;
  try {
    target = new URL(value);
  } catch {
    return false;
  }
  const origins = new Set([ctx.url.origin]);
  if (ctx.env.PUBLIC_URL) {
    try {
      origins.add(new URL(ctx.env.PUBLIC_URL).origin);
    } catch {
      // PUBLIC_URL mal escrita: solo vale el origen de la petición
    }
  }
  return origins.has(target.origin);
}

const latestSessionKey = (number: string) => `stripe:latest:${number}`;

/** POST /api/payments/checkout-session. Los importes salen del pedido, nunca del cliente. */
export async function createCheckoutSession(ctx: RouteContext): Promise<Response> {
  const { env, request } = ctx;
  if (!paymentsEnabled(env)) return DISABLED();
  if (!sameOrigin(request)) return paymentError(403, "invalid_request", "Origen no permitido.");

  const parsed = await readJsonBody(request);
  if (!parsed.ok) return paymentError(parsed.response.status, "invalid_request", "La petición de pago no es válida.");
  const body = parsed.body;
  if (!isRequest(body) || !ORDER_NUMBER.test(body.orderNumber)) {
    return paymentError(400, "invalid_request", "Faltan el pedido o el correo.");
  }
  if (!allowedReturnUrl(body.successUrl, ctx) || !allowedReturnUrl(body.cancelUrl, ctx)) {
    return paymentError(400, "invalid_request", "Las direcciones de retorno no son válidas.");
  }

  const db = await serviceClient(env, ctx.fetchFn);
  if (!db) return DISABLED();

  const orders = await db.select<OrderRow>(
    "orders",
    `select=number,status,payment_method,customer_email,total_cents&number=eq.${encodeURIComponent(body.orderNumber)}&limit=1`,
  );
  const order = orders[0];
  // Misma respuesta si no existe o el correo no coincide: no se confirma qué pedidos existen.
  if (!order || order.customer_email.toLowerCase() !== body.email.trim().toLowerCase()) {
    return paymentError(404, "order_not_found", "No encontramos ese pedido.");
  }
  if (order.payment_method !== "tarjeta" || order.status !== "nuevo") {
    return paymentError(409, "order_not_payable", "Este pedido ya no admite pago con tarjeta.");
  }
  if (order.total_cents <= 0) return paymentError(409, "order_not_payable", "El pedido no tiene importe.");

  const stripeHeaders = { authorization: `Bearer ${env.STRIPE_SECRET_KEY}` };
  const nowMs = ctx.deps.now().getTime();

  // Una sesión viva por pedido: se expira la anterior (best effort). Su evento `expired` se ignora en el webhook
  // porque ya no es la última guardada.
  const previous = env.SETUP_KV ? await env.SETUP_KV.get(latestSessionKey(order.number)) : null;

  const form = buildCheckoutForm(
    order,
    await currencyOf(db),
    { success: body.successUrl, cancel: body.cancelUrl },
    Math.floor(nowMs / 1000) + CHECKOUT_SESSION_TTL_MINUTES * 60,
  );
  const response = await ctx.fetchFn(`${STRIPE_API}/checkout/sessions`, {
    method: "POST",
    headers: {
      ...stripeHeaders,
      "content-type": "application/x-www-form-urlencoded",
      // Evita sesiones duplicadas por doble clic, sin impedir reintentos más tarde.
      "idempotency-key": `checkout-${order.number}-${order.total_cents}-${Math.floor(nowMs / 60_000)}`,
    },
    body: form,
  });
  if (!response.ok) {
    ctx.log.log("error", "stripe_session_failed", { status: response.status });
    return PROVIDER_ERROR();
  }
  const session = (await response.json()) as { id?: string; url?: string };
  if (!session.url || !session.id) return PROVIDER_ERROR();

  if (env.SETUP_KV) {
    await env.SETUP_KV.put(latestSessionKey(order.number), session.id, { expirationTtl: 2 * 24 * 3600 });
    if (previous && previous !== session.id) {
      await ctx
        .fetchFn(`${STRIPE_API}/checkout/sessions/${encodeURIComponent(previous)}/expire`, {
          method: "POST",
          headers: stripeHeaders,
        })
        .catch(() => undefined);
    }
  }
  const result: CheckoutSessionResponse = { url: session.url, sessionId: session.id };
  return json(result);
}

type StripeEvent = {
  id: string;
  type: string;
  data: {
    object: {
      id?: string;
      client_reference_id?: string | null;
      metadata?: Record<string, string> | null;
      payment_status?: string;
      payment_intent?: string | null;
      amount_total?: number | null;
    };
  };
};

function webhookResponse(applied: boolean, duplicate = false): Response {
  const body: WebhookResponse = duplicate ? { received: true, applied, duplicate } : { received: true, applied };
  return json(body);
}

/** POST /api/payments/webhook: firma verificada, idempotente. Marca como pagado o libera el pedido con las RPC. */
export async function stripeWebhook(ctx: RouteContext): Promise<Response> {
  const { env, request } = ctx;
  if (!paymentsEnabled(env) || !env.STRIPE_WEBHOOK_SECRET) return DISABLED();

  const payload = await request.text();
  if (payload.length > 512 * 1024) return paymentError(413, "invalid_request", "La petición es demasiado grande.");
  const nowSeconds = Math.floor(ctx.deps.now().getTime() / 1000);
  const valid = await verifyStripeSignature(payload, request.headers.get("stripe-signature"), env.STRIPE_WEBHOOK_SECRET, nowSeconds);
  if (!valid) {
    ctx.log.log("warn", "stripe_bad_signature");
    return paymentError(400, "invalid_request", "Firma no válida.");
  }

  let event: StripeEvent;
  try {
    event = JSON.parse(payload) as StripeEvent;
  } catch {
    return paymentError(400, "invalid_request", "El cuerpo no es JSON válido.");
  }
  const paidEvent = STRIPE_PAID_EVENTS.includes(event.type);
  const releaseEvent = STRIPE_RELEASE_EVENTS.includes(event.type);
  if (!paidEvent && !releaseEvent) return webhookResponse(false);

  // Idempotencia: un evento ya procesado no vuelve a tocar nada (Stripe reintenta). Las RPC también lo son.
  const seenKey = `stripe:event:${event.id}`;
  if (env.SETUP_KV && (await env.SETUP_KV.get(seenKey))) return webhookResponse(false, true);

  const session = event.data.object;
  const number = session.client_reference_id || session.metadata?.order_number;
  if (!number || !ORDER_NUMBER.test(number)) return webhookResponse(false);
  if (paidEvent && session.payment_status !== "paid") return webhookResponse(false);

  const db = await serviceClient(env, ctx.fetchFn);
  if (!db) return DISABLED();

  const markSeen = async () => {
    if (env.SETUP_KV) await env.SETUP_KV.put(seenKey, "1", { expirationTtl: 7 * 24 * 3600 });
  };

  try {
    if (releaseEvent) {
      // Si el cliente reintentó el pago, la sesión caducada es una antigua y el pedido sigue vivo.
      const latest = env.SETUP_KV ? await env.SETUP_KV.get(latestSessionKey(number)) : null;
      if (latest && session.id && latest !== session.id) return webhookResponse(false);
      const released = await db.rpc<{ status?: string }>(PAYMENT_RPC_RELEASE, { p_number: number });
      await markSeen();
      ctx.log.log("info", "stripe_released", { orderNumber: number, status: released?.status });
      return webhookResponse(released?.status === "cancelado");
    }

    const paid = await db.rpc<{ status?: string }>(PAYMENT_RPC_MARK_PAID, {
      p_number: number,
      p_payment_ref: session.payment_intent ?? session.id ?? "",
      p_amount_cents: session.amount_total ?? -1,
    });
    await markSeen();
    if (paid?.status !== "pagado") ctx.log.log("warn", "stripe_paid_but_not_marked", { orderNumber: number, status: paid?.status });
    else ctx.log.log("info", "stripe_paid", { orderNumber: number });
    return webhookResponse(paid?.status === "pagado");
  } catch (error) {
    // Errores de negocio de la RPC: no se reintenta (200), se registra y se avisa.
    if (error instanceof SupabaseError && ["order_not_found", "order_not_payable", "amount_mismatch"].includes(error.detail)) {
      ctx.log.log("error", `stripe_${error.detail}`, { orderNumber: number });
      if (error.detail === "amount_mismatch") {
        await ctx.deps.reporter?.capture(new Error("Importe de Stripe distinto al del pedido"), { order: number });
      }
      await markSeen();
      return webhookResponse(false);
    }
    // Fallo temporal de Supabase: que Stripe reintente.
    throw error;
  }
}
