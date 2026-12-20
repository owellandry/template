import { timingSafeEqual } from "./crypto";
import {
  isOrderEmailEvent,
  renderOrderEmail,
  type EmailBrand,
  type OrderEmailData,
  type OrderEmailEvent,
} from "./email-templates";
import type { Env } from "./env";
import { fail, json, readJsonBody } from "./http";
import { mailerFor, type Mailer } from "./mailer";
import type { RouteContext } from "./router";
import { loadInstalled } from "./setup-api";
import { serviceClient } from "./supabase";

/** Qué hay que enviar: el evento y el pedido (siempre se relee de la base de datos). */
export type OrderEventRequest = { event: OrderEmailEvent; orderId: string };

const UUID = /^[0-9a-f-]{36}$/i;

const STATUS_EVENTS: Record<string, OrderEmailEvent> = {
  pagado: "pago_recibido",
  en_transito: "pedido_enviado",
  entregado: "pedido_entregado",
  devuelto: "devolucion_recibida",
  devolucion_recibida: "devolucion_recibida",
};

function recordOf(value: unknown): Record<string, unknown> | null {
  return typeof value === "object" && value !== null && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
}

/**
 * Traduce el cuerpo recibido a un evento. Acepta el payload de un Database
 * Webhook de Supabase (`type`, `record`, `old_record`) o `{ event, orderId }`.
 * Devuelve null si no hay nada que enviar (por ejemplo, un UPDATE sin cambio de estado).
 */
export function parseOrderEvent(body: Record<string, unknown>): OrderEventRequest | null {
  if (isOrderEmailEvent(body.event) && typeof body.orderId === "string" && UUID.test(body.orderId)) {
    return { event: body.event, orderId: body.orderId };
  }
  const record = recordOf(body.record);
  if (!record || typeof record.id !== "string" || !UUID.test(record.id)) return null;
  if (body.type === "INSERT") return { event: "pedido_confirmado", orderId: record.id };
  if (body.type === "UPDATE") {
    const old = recordOf(body.old_record);
    const status = typeof record.status === "string" ? record.status : "";
    if (old && old.status === status) return null;
    const event = STATUS_EVENTS[status];
    return event ? { event, orderId: record.id } : null;
  }
  return null;
}

type OrderRow = {
  id: string;
  number: string;
  customer_name: string;
  customer_email: string;
  payment_method: string;
  subtotal_cents: number;
  shipping_cents: number;
  total_cents: number;
  tracking_number?: string | null;
  tracking_url?: string | null;
  tracking_carrier?: string | null;
};

export async function loadBrand(env: Env, fallbackUrl: string): Promise<EmailBrand> {
  const installed = env.SETUP_KV ? await loadInstalled(env.SETUP_KV).catch(() => null) : null;
  return {
    name: installed?.brand.name || "Casa Lote",
    supportEmail: installed?.brand.supportEmail || "hola@casalote.example",
    siteUrl: (env.PUBLIC_URL || fallbackUrl).replace(/\/+$/, ""),
    bankHolder: installed?.brand.bankHolder,
    bankIban: installed?.brand.bankIban,
  };
}

export type DeliverResult = "sent" | "duplicate" | "not_found" | "disabled";

/** Lee el pedido, renderiza la plantilla y envía. Idempotente por (evento, pedido) si hay KV. */
export async function deliverOrderEmail(
  env: Env,
  fetchFn: typeof fetch,
  request: OrderEventRequest,
  options: { mailer?: Mailer; fallbackUrl: string; logSink?: (line: string) => void; force?: boolean },
): Promise<DeliverResult> {
  const db = await serviceClient(env, fetchFn);
  if (!db) return "disabled";

  const dedupeKey = `email:${request.event}:${request.orderId}`;
  if (!options.force && env.SETUP_KV && (await env.SETUP_KV.get(dedupeKey))) return "duplicate";

  // `select=*` para tolerar columnas de seguimiento que se añadan al esquema más adelante.
  const orders = await db.select<OrderRow>("orders", `select=*&id=eq.${request.orderId}&limit=1`);
  const order = orders[0];
  if (!order) return "not_found";
  const items = await db.select<{ name: string; qty: number; unit_price_cents: number }>(
    "order_items",
    `select=name,qty,unit_price_cents&order_id=eq.${order.id}`,
  );
  const settings = await db.select<{ currency: string }>("shop_settings", "select=currency&limit=1");

  const data: OrderEmailData = {
    number: order.number,
    customerName: order.customer_name,
    items: items.map((item) => ({ name: item.name, qty: item.qty, unitPriceCents: item.unit_price_cents })),
    subtotalCents: order.subtotal_cents,
    shippingCents: order.shipping_cents,
    totalCents: order.total_cents,
    currency: settings[0]?.currency ?? "EUR",
    paymentMethod: order.payment_method,
    trackingNumber: order.tracking_number || undefined,
    trackingUrl: order.tracking_url || undefined,
    carrier: order.tracking_carrier || undefined,
  };
  const brand = await loadBrand(env, options.fallbackUrl);
  const rendered = renderOrderEmail(request.event, data, brand);
  const mailer = options.mailer ?? mailerFor(env, fetchFn, options.logSink);
  await mailer.send({ to: order.customer_email, ...rendered });
  if (env.SETUP_KV) await env.SETUP_KV.put(dedupeKey, "1", { expirationTtl: 30 * 24 * 3600 });
  return "sent";
}

async function authorized(request: Request, secret: string): Promise<boolean> {
  const bearer = /^Bearer\s+(.+)$/i.exec(request.headers.get("authorization") ?? "")?.[1];
  const supplied = bearer ?? request.headers.get("x-webhook-secret") ?? "";
  return supplied.length > 0 && (await timingSafeEqual(supplied, secret));
}

/** POST /api/emails/order-event: protegido por EMAIL_WEBHOOK_SECRET; usa la cola si hay binding. */
export async function orderEventEndpoint(ctx: RouteContext): Promise<Response> {
  const { env, request } = ctx;
  if (!env.EMAIL_WEBHOOK_SECRET || !env.SUPABASE_SERVICE_ROLE_KEY) {
    return fail(503, "Los emails transaccionales no están activados.", {}, "emails_disabled");
  }
  if (!(await authorized(request, env.EMAIL_WEBHOOK_SECRET))) return fail(401, "No autorizado.");

  const parsed = await readJsonBody(request, 64 * 1024);
  if (!parsed.ok) return parsed.response;
  const event = parseOrderEvent(parsed.body);
  if (!event) return json({ ok: true, ignored: true });

  if (env.EMAIL_QUEUE) {
    await env.EMAIL_QUEUE.send({ kind: "order-event", event });
    ctx.log.log("info", "email_queued", { event: event.event });
    return json({ ok: true, queued: true }, 202);
  }
  const result = await deliverOrderEmail(env, ctx.fetchFn, event, { fallbackUrl: ctx.url.origin, logSink: ctx.deps.logSink });
  ctx.log.log("info", "email_sent", { event: event.event, result });
  return json({ ok: true, result });
}

function isQueueMessage(value: unknown): value is { kind: "order-event"; event: OrderEventRequest } {
  const record = recordOf(value);
  const event = recordOf(record?.event);
  return (
    record?.kind === "order-event" && !!event && isOrderEmailEvent(event.event) && typeof event.orderId === "string"
  );
}

export type QueueBatchLike = {
  messages: Array<{ body: unknown; ack(): void; retry(options?: { delaySeconds?: number }): void }>;
};

/** Consumidor de la cola de emails: reintenta con espera si el proveedor falla. */
export async function handleEmailQueue(
  batch: QueueBatchLike,
  env: Env,
  fetchFn: typeof fetch = fetch,
  logSink?: (line: string) => void,
): Promise<void> {
  for (const message of batch.messages) {
    if (!isQueueMessage(message.body)) {
      message.ack();
      continue;
    }
    try {
      await deliverOrderEmail(env, fetchFn, message.body.event, {
        fallbackUrl: env.PUBLIC_URL ?? "https://localhost",
        logSink,
      });
      message.ack();
    } catch {
      message.retry({ delaySeconds: 60 });
    }
  }
}
