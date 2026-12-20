import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it } from "node:test";
import type { OrderEvent } from "@/domain/order/order";
import { buildTimeline, canCancel, canRefund, requireReason, requiresReason } from "@/domain/order/order-rules";
import { newOrderNotices } from "@/infrastructure/demo/demo-order-repository";
import { toInvoice, toNewOrderNotice, toOrder, toOrderEvent, type OrderRow } from "@/infrastructure/supabase/supabase-rows";
import { ADMIN_SESSION_KEY } from "@/infrastructure/storage-keys";
import { demoEnv, order as checkout, soap } from "./helpers/demo-env";
import { installMemoryStorage, uninstallStorage } from "./helpers/memory-storage";
import { makeOrder } from "./helpers/orders";

beforeEach(() => {
  installMemoryStorage();
});
afterEach(uninstallStorage);

describe("historial de estados (demo)", () => {
  it("anota el alta y cada cambio con quién, de qué a qué estado y la nota", async () => {
    const env = demoEnv();
    const placed = await env.orders.place(checkout([{ productId: soap.id, qty: 1 }]));
    localStorage.setItem(ADMIN_SESSION_KEY, "admin@tienda.es");
    await env.orders.update(placed.id, { status: "pagado", supplierRef: "" });
    await env.orders.update(placed.id, { status: "cancelado", supplierRef: "", note: "El cliente se arrepintió" });

    const events = await env.orders.events(placed.id);
    assert.deepEqual(
      events.map((event) => [event.fromStatus, event.toStatus, event.actor]),
      [
        [null, "nuevo", "cliente"],
        ["nuevo", "pagado", "admin@tienda.es"],
        ["pagado", "cancelado", "admin@tienda.es"],
      ],
    );
    assert.equal(events[2]?.note, "El cliente se arrepintió");
  });

  it("no anota nada si el estado no cambia, pero guarda el seguimiento", async () => {
    const env = demoEnv();
    const placed = await env.orders.place(checkout([{ productId: soap.id, qty: 1 }]));
    await env.orders.update(placed.id, {
      status: "nuevo",
      supplierRef: "",
      trackingNumber: " 123ABC ",
      trackingCarrier: "Correos",
      trackingUrl: "https://seguir.example/123ABC",
    });
    assert.equal((await env.orders.events(placed.id)).length, 1);
    const saved = (await env.orders.list()).find((entry) => entry.id === placed.id);
    assert.equal(saved?.trackingNumber, "123ABC");
    assert.equal(saved?.trackingCarrier, "Correos");
  });

  it("cancelar devuelve el stock y queda en el historial; sin eventos la línea de tiempo deduce el alta", async () => {
    const env = demoEnv();
    const before = env.stockOf(soap.id);
    const placed = await env.orders.place(checkout([{ productId: soap.id, qty: 1 }]));
    await env.orders.update(placed.id, { status: "cancelado", supplierRef: "", note: "Sin stock real" });
    assert.equal(env.stockOf(soap.id), before);
    const seed = (await env.orders.list()).find((entry) => entry.id !== placed.id);
    assert.ok(seed);
    const lines = buildTimeline(seed, await env.orders.events(seed.id));
    assert.equal(lines.length, 1);
    assert.equal(lines[0]?.status, "nuevo");
  });

  it("emite la factura una sola vez, con número correlativo, y rechaza pedidos cancelados", async () => {
    const env = demoEnv();
    const a = await env.orders.place(checkout([{ productId: soap.id, qty: 1 }]));
    const b = await env.orders.place(checkout([{ productId: soap.id, qty: 1 }]));
    const first = await env.orders.issueInvoice(a.id, 2100);
    assert.equal(first.number, 1);
    assert.deepEqual(await env.orders.issueInvoice(a.id, 1000), first);
    assert.equal((await env.orders.issueInvoice(b.id, 2100)).number, 2);
    assert.equal((await env.orders.getInvoice(b.id))?.orderId, b.id);
    assert.equal(await env.orders.getInvoice("nada"), null);
    await env.orders.update(a.id, { status: "cancelado", supplierRef: "", note: "prueba" });
    const c = await env.orders.place(checkout([{ productId: soap.id, qty: 1 }]));
    await env.orders.update(c.id, { status: "cancelado", supplierRef: "", note: "prueba" });
    await assert.rejects(() => env.orders.issueInvoice(c.id, 2100), /no se factura/);
  });

  it("marca el envío al taller (simulado en la demo)", async () => {
    const env = demoEnv();
    const placed = await env.orders.place(checkout([{ productId: soap.id, qty: 1 }]));
    const supplierId = placed.items[0]?.supplierId ?? "";
    const result = await env.orders.sendToSupplier(placed.id, supplierId);
    assert.equal(result.simulated, true);
    assert.equal((await env.orders.list()).find((entry) => entry.id === placed.id)?.supplierSentAt, result.sentAt);
    await assert.rejects(() => env.orders.sendToSupplier(placed.id, "otro"), /no tiene piezas/);
  });
});

describe("reglas de cancelación y reembolso", () => {
  it("exige motivo", () => {
    assert.throws(() => requireReason("  "), /motivo/);
    assert.equal(requireReason(" Duplicado "), "Duplicado");
    assert.throws(() => requireReason("x".repeat(301)));
    assert.equal(requiresReason("cancelado"), true);
    assert.equal(requiresReason("pagado"), false);
  });

  it("cancela mientras está abierto y reembolsa lo cobrado sin devolución pendiente", () => {
    assert.equal(canCancel("en_transito"), true);
    assert.equal(canCancel("entregado"), false);
    assert.equal(canRefund(makeOrder({ status: "entregado" })), true);
    assert.equal(canRefund(makeOrder({ status: "nuevo" })), false);
    const pending = makeOrder({
      status: "devolucion",
      returnRequest: { id: "r", reason: "otro", comment: "", status: "solicitada", note: "", createdAt: "", resolvedAt: null },
    });
    assert.equal(canRefund(pending), false);
  });
});

describe("avisos de pedidos nuevos", () => {
  it("detecta los pedidos que no se conocían", () => {
    const orders = [makeOrder({ id: "a" }), makeOrder({ id: "b", number: "CL-2" })];
    const notices = newOrderNotices(new Set(["a"]), orders);
    assert.deepEqual(notices.map((notice) => notice.number), ["CL-2"]);
  });

  it("convierte las filas de Supabase", () => {
    assert.equal(toNewOrderNotice({ customer_name: "x" }), null);
    assert.deepEqual(toNewOrderNotice({ id: "1", number: "CL-1", customer_name: "Ada", total_cents: 500 }), {
      id: "1",
      number: "CL-1",
      customerName: "Ada",
      totalCents: 500,
    });
    const event: OrderEvent = toOrderEvent({
      id: "e",
      order_id: "o",
      actor: "a@b.es",
      from_status: null,
      to_status: "nuevo",
      note: "",
      created_at: "2026-12-01T00:00:00Z",
    });
    assert.equal(event.orderId, "o");
    assert.equal(toInvoice({ id: "i", order_id: "o", series: "F2026", number: 3, vat_bp: 2100, issued_at: "x" }).number, 3);
    const row = { ...makeRow(), tracking_number: "T1", supplier_sent_at: "2026-12-02T00:00:00Z" };
    assert.equal(toOrder(row).trackingNumber, "T1");
    assert.equal(toOrder(makeRow()).supplierSentAt, null);
  });
});

function makeRow(): OrderRow {
  return {
    id: "o",
    number: "CL-1",
    status: "nuevo",
    customer_name: "Ada",
    customer_email: "a@b.es",
    customer_phone: "",
    address_line: "Calle 1",
    city: "León",
    postal_code: "24001",
    country: "España",
    notes: "",
    payment_method: "transferencia",
    subtotal_cents: 100,
    shipping_cents: 0,
    total_cents: 100,
    cost_cents: 50,
    supplier_ref: "",
    created_at: "2026-12-01T00:00:00Z",
    order_items: [],
  };
}
