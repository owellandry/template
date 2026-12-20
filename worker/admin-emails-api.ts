import { isOrderEmailEvent, renderSupplierOrderEmail } from "./email-templates";
import { deliverOrderEmail, loadBrand } from "./emails-api";
import type { Env } from "./env";
import { fail, json, readJsonBody, sameOrigin } from "./http";
import { isAdminToken } from "./images-api";
import { mailerFor } from "./mailer";
import type { RouteContext } from "./router";
import { serviceClient, type SupabaseRest } from "./supabase";

const UUID = /^[0-9a-f-]{36}$/i;

type Gate = { ok: true; db: SupabaseRest } | { ok: false; response: Response };

/** Solo el admin (JWT de Supabase + rol en `profiles`) y con la clave de servicio configurada. */
async function adminGate(ctx: RouteContext): Promise<Gate> {
  const { env, request } = ctx;
  if (!env.SUPABASE_SERVICE_ROLE_KEY) {
    return { ok: false, response: fail(503, "Los emails no están activados.", {}, "emails_disabled") };
  }
  if (!sameOrigin(request)) return { ok: false, response: fail(403, "Origen no permitido.") };
  const token = /^Bearer\s+(.+)$/i.exec(request.headers.get("authorization") ?? "")?.[1];
  if (!token || !(await isAdminToken(ctx, token))) {
    return { ok: false, response: fail(401, "Solo el administrador puede hacer esto.") };
  }
  const db = await serviceClient(env as Env, ctx.fetchFn);
  if (!db) return { ok: false, response: fail(503, "Falta la conexión con Supabase.", {}, "emails_disabled") };
  return { ok: true, db };
}

type OrderRow = {
  id: string;
  number: string;
  customer_name: string;
  customer_email: string;
  customer_phone?: string | null;
  address_line: string;
  city: string;
  postal_code: string;
  country: string;
  notes?: string | null;
};

type ItemRow = { supplier_id: string; supplier_sku: string; name: string; variant_label?: string | null; qty: number };
type SupplierRow = { id: string; name: string; contact_email: string };

/** POST /api/emails/supplier-order { orderId, supplierId }: manda al taller las piezas suyas del pedido. */
export async function supplierOrderEndpoint(ctx: RouteContext): Promise<Response> {
  const gate = await adminGate(ctx);
  if (!gate.ok) return gate.response;
  const parsed = await readJsonBody(ctx.request);
  if (!parsed.ok) return parsed.response;
  const { orderId, supplierId } = parsed.body;
  if (typeof orderId !== "string" || !UUID.test(orderId) || typeof supplierId !== "string" || !UUID.test(supplierId)) {
    return fail(400, "Faltan el pedido o el taller.");
  }
  const { db } = gate;

  const order = (await db.select<OrderRow>("orders", `select=*&id=eq.${orderId}&limit=1`))[0];
  if (!order) return fail(404, "Ese pedido no existe.");
  const supplier = (await db.select<SupplierRow>("suppliers", `select=id,name,contact_email&id=eq.${supplierId}&limit=1`))[0];
  if (!supplier?.contact_email) return fail(404, "Ese taller no existe o no tiene correo.");
  const items = (
    await db.select<ItemRow>(
      "order_items",
      `select=supplier_id,supplier_sku,name,variant_label,qty&order_id=eq.${orderId}&supplier_id=eq.${supplierId}`,
    )
  ).filter((item) => item.supplier_id === supplierId);
  if (items.length === 0) return fail(400, "Ese taller no tiene piezas en el pedido.");

  const brand = await loadBrand(ctx.env, ctx.url.origin);
  const rendered = renderSupplierOrderEmail(
    {
      orderNumber: order.number,
      supplierName: supplier.name,
      shipTo: {
        name: order.customer_name,
        address: order.address_line,
        postalCode: order.postal_code,
        city: order.city,
        country: order.country,
        phone: order.customer_phone || undefined,
      },
      customerEmail: order.customer_email,
      items: items.map((item) => ({
        sku: item.supplier_sku,
        name: item.name,
        variantLabel: item.variant_label || undefined,
        qty: item.qty,
      })),
      notes: order.notes || undefined,
    },
    brand,
  );
  const mailer = mailerFor(ctx.env, ctx.fetchFn, ctx.deps.logSink);
  try {
    await mailer.send({ to: supplier.contact_email, ...rendered });
  } catch {
    ctx.log.log("warn", "supplier_email_failed", { orderId });
    return fail(502, "El proveedor de email rechazó el mensaje. Prueba de nuevo en un rato.");
  }
  const sentAt = new Date().toISOString();
  await db.patch("orders", `id=eq.${orderId}`, { supplier_sent_at: sentAt });
  ctx.log.log("info", "supplier_email_sent", { orderId, supplierId });
  return json({ ok: true, result: "sent", sentAt });
}

/** POST /api/admin/emails/order-event { orderId, event }: reenvía al cliente el email de un evento (sin el secreto del webhook). */
export async function resendCustomerEmailEndpoint(ctx: RouteContext): Promise<Response> {
  const gate = await adminGate(ctx);
  if (!gate.ok) return gate.response;
  const parsed = await readJsonBody(ctx.request);
  if (!parsed.ok) return parsed.response;
  const { orderId, event } = parsed.body;
  if (typeof orderId !== "string" || !UUID.test(orderId) || !isOrderEmailEvent(event)) {
    return fail(400, "Faltan el pedido o el tipo de email.");
  }
  const result = await deliverOrderEmail(
    ctx.env,
    ctx.fetchFn,
    { event, orderId },
    { fallbackUrl: ctx.url.origin, logSink: ctx.deps.logSink, force: true },
  );
  if (result === "not_found") return fail(404, "Ese pedido no existe.");
  if (result === "disabled") return fail(503, "Los emails no están activados.", {}, "emails_disabled");
  ctx.log.log("info", "email_resent", { event, result });
  return json({ ok: true, result });
}
