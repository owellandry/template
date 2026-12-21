import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { Order } from "@/domain/order/order";
import {
  monthLabel,
  monthlyReport,
  ordersInRange,
  rangeProblem,
  salesBySupplier,
  topProducts,
  totals,
} from "@/domain/reports/reports";

function order(id: string, createdAt: string, overrides: Partial<Order> = {}): Order {
  return {
    id,
    number: `CL-${id}`,
    status: "pagado",
    customerName: "Ana",
    customerEmail: "ana@example.com",
    customerPhone: "",
    addressLine: "",
    city: "",
    postalCode: "",
    country: "España",
    notes: "",
    paymentMethod: "transferencia",
    paymentRef: "",
    shippingMethod: "envio",
    shippingZone: "peninsula",
    couponCode: "",
    subtotalCents: 3000,
    discountCents: 0,
    shippingCents: 490,
    totalCents: 3490,
    costCents: 1000,
    supplierRef: "",
    createdAt,
    returnRequest: null,
    trackingNumber: "",
    trackingUrl: "",
    trackingCarrier: "",
    supplierSentAt: null,
    items: [
      { id: `${id}-1`, productId: "a", variantId: null, variantLabel: "", supplierId: "s1", name: "Taza", supplierSku: "T", qty: 2, unitPriceCents: 1000, unitCostCents: 300 },
      { id: `${id}-2`, productId: "b", variantId: null, variantLabel: "", supplierId: "s2", name: "Lámpara", supplierSku: "L", qty: 1, unitPriceCents: 1000, unitCostCents: 400 },
    ],
    ...overrides,
  };
}

const orders: Order[] = [
  order("1", "2026-10-05T10:00:00.000Z"),
  order("2", "2026-10-20T10:00:00.000Z", { totalCents: 5490, subtotalCents: 5000, costCents: 2000 }),
  order("3", "2026-12-02T10:00:00.000Z"),
  order("4", "2026-12-03T10:00:00.000Z", { status: "cancelado" }),
  order("5", "2026-11-30T23:59:59.000Z", { status: "reembolsado" }),
];

describe("informes", () => {
  it("ignora cancelados y reembolsados y filtra por rango, con los dos extremos incluidos", () => {
    assert.equal(ordersInRange(orders, { from: null, to: null }).length, 3);
    assert.deepEqual(ordersInRange(orders, { from: "2026-10-20", to: "2026-12-02" }).map((o) => o.id), ["2", "3"]);
    assert.equal(ordersInRange(orders, { from: "2026-12-03", to: null }).length, 0);
  });

  it("calcula ventas, pedidos, ticket medio y margen", () => {
    const sum = totals(ordersInRange(orders, { from: null, to: null }));
    assert.equal(sum.orders, 3);
    assert.equal(sum.revenueCents, 3490 + 5490 + 3490);
    assert.equal(sum.marginCents, 2000 + 3000 + 2000);
    assert.equal(sum.avgTicketCents, Math.round(12470 / 3));
    assert.deepEqual(totals([]), { orders: 0, revenueCents: 0, marginCents: 0, avgTicketCents: 0 });
  });

  it("agrupa por mes y rellena los meses vacíos del medio", () => {
    const rows = monthlyReport(orders);
    assert.deepEqual(rows.map((row) => row.month), ["2026-10", "2026-11", "2026-12"]);
    assert.equal(rows[0]?.orders, 2);
    assert.equal(rows[1]?.orders, 0);
    assert.equal(rows[1]?.avgTicketCents, 0);
    assert.equal(rows[2]?.revenueCents, 3490);
    assert.deepEqual(monthlyReport([]), []);
    assert.deepEqual(monthlyReport(orders, { from: "2026-12-01", to: null }).map((row) => row.month), ["2026-12"]);
  });

  it("cruza el cambio de año al rellenar meses", () => {
    const rows = monthlyReport([order("a", "2026-11-10T00:00:00.000Z"), order("b", "2027-01-10T00:00:00.000Z")]);
    assert.deepEqual(rows.map((row) => row.month), ["2026-11", "2026-12", "2027-01"]);
  });

  it("ordena las piezas por unidades y por margen, con desempate estable", () => {
    const byUnits = topProducts(orders, "units", 5);
    assert.deepEqual(byUnits.map((row) => [row.name, row.units]), [["Taza", 6], ["Lámpara", 3]]);
    const byMargin = topProducts(orders, "margin", 1);
    assert.equal(byMargin.length, 1);
    assert.equal(byMargin[0]?.name, "Taza");
    assert.equal(byMargin[0]?.marginCents, 6 * 700);
    assert.deepEqual(topProducts(orders, "units", 0), []);
  });

  it("suma las ventas por proveedor y marca los desconocidos", () => {
    const rows = salesBySupplier(orders, [{ id: "s1", name: "Barro" }]);
    assert.equal(rows[0]?.name, "Barro");
    assert.equal(rows[0]?.revenueCents, 6 * 1000);
    assert.equal(rows[0]?.costCents, 6 * 300);
    assert.equal(rows[0]?.marginCents, 6 * 700);
    assert.equal(rows[1]?.name, "Proveedor desconocido");
  });

  it("valida el rango y formatea el mes", () => {
    assert.equal(rangeProblem({ from: "2026-01-01", to: "2026-02-01" }), null);
    assert.match(rangeProblem({ from: "2026-03-01", to: "2026-02-01" }) ?? "", /posterior/);
    assert.match(rangeProblem({ from: "ayer", to: null }) ?? "", /válidas/);
    assert.equal(monthLabel("2026-12"), "dic 2026");
    assert.equal(monthLabel("raro"), "raro");
  });
});
