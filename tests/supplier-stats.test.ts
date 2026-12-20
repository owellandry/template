import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { OrderEvent } from "@/domain/order/order";
import { ordersOfSupplier, supplierStats } from "@/domain/supplier/supplier-stats";
import { makeOrder } from "./helpers/orders";

const shipped = (orderId: string, at: string): OrderEvent => ({
  id: `e-${orderId}`,
  orderId,
  actor: "admin",
  fromStatus: "al_proveedor",
  toStatus: "en_transito",
  note: "",
  createdAt: at,
});

describe("estadísticas de proveedor", () => {
  const orders = [
    makeOrder({ id: "a", supplierSentAt: "2026-12-01T10:00:00Z" }),
    makeOrder({ id: "b", supplierSentAt: "2026-12-02T10:00:00Z", createdAt: "2026-12-02T09:00:00Z" }),
    makeOrder({ id: "c", status: "cancelado" }),
    makeOrder({ id: "d", items: [{ ...makeOrder().items[0], id: "i9", supplierId: "otro" }] as ReturnType<typeof makeOrder>["items"] }),
  ];
  const events = [shipped("a", "2026-12-04T10:00:00Z"), shipped("b", "2026-12-07T10:00:00Z")];

  it("cuenta pedidos del taller, sin cancelados, con ventas y coste de sus piezas", () => {
    const stats = supplierStats(orders, events, "s-1");
    assert.equal(stats.orderCount, 2);
    assert.equal(stats.salesCents, 4000);
    assert.equal(stats.costCents, 1800);
  });

  it("mide el plazo real entre el envío al taller y «en tránsito»", () => {
    const stats = supplierStats(orders, events, "s-1");
    assert.equal(stats.measured, 2);
    assert.equal(stats.avgLeadDays, 4);
  });

  it("sin envío anotado o sin evento no hay plazo", () => {
    const stats = supplierStats(orders, [], "s-1");
    assert.equal(stats.avgLeadDays, null);
    assert.equal(stats.measured, 0);
  });

  it("lista los pedidos que incluyen al taller", () => {
    assert.deepEqual(ordersOfSupplier(orders, "otro").map((order) => order.id), ["d"]);
  });
});
