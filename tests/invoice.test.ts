import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  canInvoice,
  formatInvoiceNumber,
  invoiceLines,
  invoiceSeries,
  nextInvoiceNumber,
  splitVat,
  vatBpFromPercent,
} from "@/domain/order/invoice";
import { makeOrder } from "./helpers/orders";

describe("IVA y factura", () => {
  it("desglosa un precio con IVA incluido y base + cuota = total", () => {
    assert.deepEqual(splitVat(12100, 2100), { netCents: 10000, vatCents: 2100, grossCents: 12100 });
    const odd = splitVat(999, 2100);
    assert.equal(odd.netCents, 826);
    assert.equal(odd.netCents + odd.vatCents, 999);
    assert.deepEqual(splitVat(-1210, 2100), { netCents: -1000, vatCents: -210, grossCents: -1210 });
    assert.deepEqual(splitVat(500, 0), { netCents: 500, vatCents: 0, grossCents: 500 });
  });

  it("valida el tipo de IVA", () => {
    assert.equal(vatBpFromPercent(21), 2100);
    assert.equal(vatBpFromPercent(10.5), 1050);
    assert.throws(() => vatBpFromPercent(-1));
    assert.throws(() => vatBpFromPercent(80));
    assert.throws(() => vatBpFromPercent(Number.NaN));
  });

  it("redondea por línea e incluye descuento y envío; el total coincide con lo cobrado", () => {
    const order = makeOrder({
      couponCode: "BIENVENIDA10",
      discountCents: 300,
      subtotalCents: 2997,
      shippingCents: 490,
      totalCents: 3187,
      items: [
        { id: "i1", productId: "p", variantId: null, variantLabel: "M", supplierId: "s", name: "Taza", supplierSku: "T", qty: 3, unitPriceCents: 999, unitCostCents: 300 },
      ],
    });
    const { lines, totals } = invoiceLines(order, 2100);
    assert.deepEqual(lines.map((line) => line.id), ["i1", "descuento", "envio"]);
    assert.equal(lines[0]?.description, "Taza · M");
    assert.equal(totals.grossCents, order.totalCents);
    assert.equal(totals.netCents + totals.vatCents, totals.grossCents);
    assert.equal(
      totals.vatCents,
      lines.reduce((sum, line) => sum + line.vatCents, 0),
    );
    assert.ok((lines[1]?.grossCents ?? 0) < 0);
  });

  it("numera sin huecos y por serie", () => {
    assert.equal(invoiceSeries(new Date("2026-12-20T10:00:00Z")), "F2026");
    assert.equal(formatInvoiceNumber("F2026", 7), "F2026-0007");
    const base = { id: "x", orderId: "o", vatBp: 2100, issuedAt: "2026-12-01T00:00:00Z" };
    assert.equal(nextInvoiceNumber([], "F2026"), 1);
    assert.equal(nextInvoiceNumber([{ ...base, series: "F2026", number: 1 }, { ...base, series: "F2025", number: 40 }], "F2026"), 2);
  });

  it("no factura pedidos cancelados ni reembolsados", () => {
    assert.equal(canInvoice("pagado"), true);
    assert.equal(canInvoice("cancelado"), false);
    assert.equal(canInvoice("reembolsado"), false);
  });
});
