import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { renderSupplierOrderEmail } from "../worker/email-templates";
import type { Env } from "../worker/env";
import { handleRequest } from "../worker/index";
import { fakeFetch, FakeKv, makeDeps, ORDER_ID, request, type FetchCall } from "./helpers/worker-fakes";

const SUPPLIER_ID = "99999999-8888-7777-6666-555555555555";
const USER_ID = "aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee";
const ENV: Env = {
  SUPABASE_URL: "https://abc.supabase.co",
  SUPABASE_ANON_KEY: "anon",
  SUPABASE_SERVICE_ROLE_KEY: "service",
  RESEND_API_KEY: "re_key",
  MAIL_FROM: "Tienda <pedidos@tienda.example>",
};

const order = {
  id: ORDER_ID,
  number: "CL-2612-1001",
  customer_name: "Ada Lovelace",
  customer_email: "ada@example.com",
  customer_phone: "600",
  address_line: "Calle <Mayor> 1",
  city: "León",
  postal_code: "24001",
  country: "España",
  notes: "",
  payment_method: "transferencia",
  subtotal_cents: 2000,
  shipping_cents: 490,
  total_cents: 2490,
};

function backend(options: { admin?: boolean; resendStatus?: number } = {}) {
  const admin = options.admin ?? true;
  return fakeFetch((call: FetchCall) => {
    if (call.url.endsWith("/auth/v1/user")) return call.headers.authorization === "Bearer jwt-ok" ? { body: { id: USER_ID } } : { status: 401 };
    if (call.url.includes("/rest/v1/profiles")) return { body: [{ role: admin ? "admin" : "cliente" }] };
    if (call.url.includes("/rest/v1/orders") && call.method === "GET") return { body: [order] };
    if (call.url.includes("/rest/v1/orders") && call.method === "PATCH") return { body: [order] };
    if (call.url.includes("/rest/v1/suppliers")) return { body: [{ id: SUPPLIER_ID, name: "Barro y Luz", contact_email: "pedidos@barro.example" }] };
    if (call.url.includes("/rest/v1/order_items")) {
      return { body: [{ supplier_id: SUPPLIER_ID, supplier_sku: "BL-1", name: "Taza", variant_label: "Azul", qty: 2 }] };
    }
    if (call.url.includes("/rest/v1/shop_settings")) return { body: [{ currency: "EUR" }] };
    if (call.url.startsWith("https://api.resend.com")) return { status: options.resendStatus ?? 200, body: { id: "m1" } };
    return undefined;
  });
}

const post = (path: string, body: unknown, token = "jwt-ok", headers: Record<string, string> = {}) =>
  request(path, { method: "POST", body: body as object, headers: { authorization: `Bearer ${token}`, ...headers } });

describe("worker: emails del panel", () => {
  it("la plantilla del taller no lleva precios y escapa el HTML", () => {
    const rendered = renderSupplierOrderEmail(
      {
        orderNumber: "CL-1",
        supplierName: "Taller <b>",
        shipTo: { name: "Ada", address: "Calle 1", postalCode: "24001", city: "León", country: "España" },
        customerEmail: "ada@example.com",
        items: [{ sku: "BL-1", name: "Taza", variantLabel: "Azul", qty: 2 }],
      },
      { name: "Casa Lote", supportEmail: "hola@casa.example", siteUrl: "https://casa.example" },
    );
    assert.ok(rendered.text.includes("BL-1 · Taza (Azul) · x2"));
    assert.ok(!/€|EUR/.test(rendered.text));
    assert.ok(rendered.html.includes("Taller &lt;b&gt;"));
    assert.equal(rendered.subject, "Pedido CL-1 · Casa Lote");
  });

  it("POST /api/emails/supplier-order envía al taller y anota la fecha", async () => {
    const { fetch, calls } = backend();
    const response = await handleRequest(post("/api/emails/supplier-order", { orderId: ORDER_ID, supplierId: SUPPLIER_ID }), ENV, makeDeps({ fetch }));
    assert.equal(response.status, 200);
    const body = (await response.json()) as { result: string; sentAt: string };
    assert.equal(body.result, "sent");
    const mail = calls.find((call) => call.url.startsWith("https://api.resend.com"));
    assert.ok(mail);
    const sent = JSON.parse(mail.body) as { to: string[]; text: string; html: string };
    assert.deepEqual(sent.to, ["pedidos@barro.example"]);
    assert.ok(sent.text.includes("BL-1 · Taza (Azul) · x2"));
    assert.ok(sent.html.includes("Calle &lt;Mayor&gt; 1"));
    const patch = calls.find((call) => call.method === "PATCH");
    assert.equal((JSON.parse(patch?.body ?? "{}") as { supplier_sent_at: string }).supplier_sent_at, body.sentAt);
    // Las lecturas usan la service role; la comprobación del admin, el JWT del usuario.
    assert.equal(calls.find((call) => call.url.includes("/rest/v1/order_items"))?.headers.apikey, "service");
    assert.equal(calls.find((call) => call.url.includes("/rest/v1/profiles"))?.headers.authorization, "Bearer jwt-ok");
  });

  it("rechaza sin sesión de admin, con token ajeno, con otro origen y sin clave de servicio", async () => {
    const body = { orderId: ORDER_ID, supplierId: SUPPLIER_ID };
    const run = (req: Request, env: Env = ENV, admin = true) => handleRequest(req, env, makeDeps({ fetch: backend({ admin }).fetch }));
    assert.equal((await run(request("/api/emails/supplier-order", { method: "POST", body }))).status, 401);
    assert.equal((await run(post("/api/emails/supplier-order", body, "otro"))).status, 401);
    assert.equal((await run(post("/api/emails/supplier-order", body), ENV, false)).status, 401);
    assert.equal((await run(post("/api/emails/supplier-order", body, "jwt-ok", { origin: "https://malo.example" }))).status, 403);
    assert.equal((await run(post("/api/emails/supplier-order", body), { ...ENV, SUPABASE_SERVICE_ROLE_KEY: undefined })).status, 503);
  });

  it("valida el cuerpo y responde 502 si el proveedor de email falla (sin anotar la fecha)", async () => {
    const bad = await handleRequest(post("/api/emails/supplier-order", { orderId: "x", supplierId: SUPPLIER_ID }), ENV, makeDeps({ fetch: backend().fetch }));
    assert.equal(bad.status, 400);
    const failing = backend({ resendStatus: 500 });
    const response = await handleRequest(post("/api/emails/supplier-order", { orderId: ORDER_ID, supplierId: SUPPLIER_ID }), ENV, makeDeps({ fetch: failing.fetch }));
    assert.equal(response.status, 502);
    assert.ok(!failing.calls.some((call) => call.method === "PATCH"));
  });

  it("POST /api/admin/emails/order-event reenvía sin tocar el secreto del webhook y salta la idempotencia", async () => {
    const kv = new FakeKv();
    await kv.put(`email:pedido_enviado:${ORDER_ID}`, "1");
    const { fetch, calls } = backend();
    const env: Env = { ...ENV, SETUP_KV: kv, EMAIL_WEBHOOK_SECRET: "secreto-webhook" };
    const response = await handleRequest(post("/api/admin/emails/order-event", { orderId: ORDER_ID, event: "pedido_enviado" }), env, makeDeps({ fetch }));
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { ok: true, result: "sent" });
    const mail = calls.find((call) => call.url.startsWith("https://api.resend.com"));
    assert.deepEqual((JSON.parse(mail?.body ?? "{}") as { to: string[] }).to, ["ada@example.com"]);
    assert.ok(!calls.some((call) => JSON.stringify(call).includes("secreto-webhook")));
  });

  it("el reenvío exige admin y un evento válido", async () => {
    const run = (req: Request) => handleRequest(req, ENV, makeDeps({ fetch: backend().fetch }));
    assert.equal((await run(post("/api/admin/emails/order-event", { orderId: ORDER_ID, event: "pedido_enviado" }, "otro"))).status, 401);
    assert.equal((await run(post("/api/admin/emails/order-event", { orderId: ORDER_ID, event: "inventado" }))).status, 400);
  });
});
