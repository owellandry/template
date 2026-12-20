import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { marginPercent, quote } from "@/domain/pricing/pricing";
import { supplierPurchases } from "@/domain/order/purchase-order";
import { buildSeedOrders, seedProducts, seedSuppliers } from "@/infrastructure/demo/seed";
import { eurosToCents } from "@/domain/shared/money";
import { slugify } from "@/domain/shared/text";
import type { Order } from "@/domain/order/order";

describe("precios", () => {
  it("cobra 4,90 € por debajo de 50 €", () => {
    const soap = seedProducts.find((product) => product.slug === "jabon-de-oliva");
    assert.ok(soap);
    const priced = quote(seedProducts, [{ productId: soap.id, qty: 1 }]);
    assert.equal(priced.shippingCents, 490);
    assert.equal(priced.totalCents, 900 + 490);
    assert.equal(priced.costCents, 250);
  });

  it("hace el envío gratis al llegar a 50 €", () => {
    const bag = seedProducts.find((product) => product.slug === "bolsa-de-lona-cruda");
    const notebook = seedProducts.find((product) => product.slug === "cuaderno-de-lino");
    assert.ok(bag && notebook);
    const priced = quote(seedProducts, [
      { productId: bag.id, qty: 1 },
      { productId: notebook.id, qty: 1 },
    ]);
    assert.equal(priced.subtotalCents, 5000);
    assert.equal(priced.shippingCents, 0);
    assert.equal(priced.costCents, 1600);
  });

  it("no vende una pieza agotada en el taller", () => {
    const soap = seedProducts.find((product) => product.slug === "jabon-de-oliva");
    assert.ok(soap);
    assert.throws(
      () => quote([{ ...soap, supplierStock: "agotado" }], [{ productId: soap.id, qty: 1 }]),
      /no hay/,
    );
  });
});

describe("pedidos de ejemplo", () => {
  it("deja uno pagado listo para mandar al proveedor", () => {
    const orders = buildSeedOrders();
    const paid = orders.find((order) => order.status === "pagado");
    assert.ok(paid);
    assert.equal(paid.number, "CL-2612-1003");
    assert.equal(paid.totalCents, 5000);
    assert.equal(paid.shippingCents, 0);
    assert.equal(paid.costCents, 1600);
    assert.equal(paid.supplierRef, "");
  });

  it("calcula el contra entrega con envío", () => {
    const fresh = buildSeedOrders().find((order) => order.status === "nuevo");
    assert.ok(fresh);
    assert.equal(fresh.subtotalCents, 3400);
    assert.equal(fresh.shippingCents, 490);
    assert.equal(fresh.totalCents, 3890);
  });
});

describe("pedido al proveedor", () => {
  it("separa un texto por taller", () => {
    const [first, second] = seedProducts;
    const order: Order = {
      id: "order",
      number: "CL-2612-2000",
      status: "pagado",
      customerName: "Ada",
      customerEmail: "ada@example.com",
      customerPhone: "",
      addressLine: "Calle Mayor 1",
      city: "León",
      postalCode: "24001",
      country: "España",
      notes: "",
      paymentMethod: "transferencia",
      paymentRef: "",
      shippingMethod: "envio",
      shippingZone: "peninsula",
      couponCode: "",
      discountCents: 0,
      returnRequest: null,
      subtotalCents: 1,
      shippingCents: 0,
      totalCents: 1,
      costCents: 1,
      supplierRef: "",
      trackingNumber: "",
      trackingUrl: "",
      trackingCarrier: "",
      supplierSentAt: null,
      createdAt: "2026-12-20T00:00:00.000Z",
      items: [
        {
          id: "a",
          productId: first.id,
          variantId: null,
          variantLabel: "",
          supplierId: first.supplierId,
          name: first.name,
          supplierSku: first.supplierSku,
          qty: 1,
          unitPriceCents: first.priceCents,
          unitCostCents: first.costCents,
        },
        {
          id: "b",
          productId: second.id,
          variantId: null,
          variantLabel: "",
          supplierId: second.supplierId,
          name: second.name,
          supplierSku: second.supplierSku,
          qty: 1,
          unitPriceCents: second.priceCents,
          unitCostCents: second.costCents,
        },
      ],
    };
    const notes = supplierPurchases(order, seedSuppliers);
    assert.equal(notes.length, 1);
    assert.match(notes[0].text, /BL-LAMP/);
    assert.match(notes[0].text, /BL-TAZA/);
    assert.match(notes[0].text, /Calle Mayor 1/);
    assert.equal(marginPercent(4200, 1800), 57);
  });
});

describe("texto", () => {
  it("limpia acentos del enlace", () => {
    assert.equal(slugify("Lámpara de mesa"), "lampara-de-mesa");
  });

  it("acepta coma o punto en el importe", () => {
    assert.equal(eurosToCents("18,50"), 1850);
    assert.equal(eurosToCents("18.5"), 1850);
  });
});
