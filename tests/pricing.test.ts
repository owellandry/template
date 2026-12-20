import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  marginCents,
  marginPercent,
  quote,
  shippingCentsFor,
} from "@/domain/pricing/pricing";
import { defaultShippingSettings } from "@/domain/shared/shop";
import { product } from "./helpers/fixtures";

const SHIPPING_CENTS = defaultShippingSettings.shippingCents;
const FREE_SHIPPING_FROM_CENTS = defaultShippingSettings.freeShippingFromCents;

const line = (productId = "p-1", qty = 1) => ({ productId, qty });

describe("envío por importe (valores por defecto)", () => {
  it("usa 4,90 € y 50 € como límite", () => {
    assert.equal(SHIPPING_CENTS, 490);
    assert.equal(FREE_SHIPPING_FROM_CENTS, 5000);
  });

  it("cobra envío a 49,99 €", () => {
    assert.equal(shippingCentsFor(4999), 490);
  });

  it("es gratis a 50,00 € justos", () => {
    assert.equal(shippingCentsFor(5000), 0);
  });

  it("es gratis por encima de 50 €", () => {
    assert.equal(shippingCentsFor(5001), 0);
  });

  it("no cobra envío con importe cero o negativo", () => {
    assert.equal(shippingCentsFor(0), 0);
    assert.equal(shippingCentsFor(-100), 0);
  });

  it("cobra envío con un solo céntimo", () => {
    assert.equal(shippingCentsFor(1), 490);
  });
});

describe("presupuesto de la cesta", () => {
  it("rechaza la cesta vacía", () => {
    assert.throws(() => quote([product()], []), /vacía/);
  });

  it("rechaza más de 30 líneas", () => {
    const items = Array.from({ length: 31 }, () => line());
    assert.throws(() => quote([product()], items), /demasiadas/);
  });

  it("acepta 30 líneas", () => {
    const items = Array.from({ length: 30 }, () => line());
    assert.equal(quote([product({ priceCents: 100 })], items).subtotalCents, 3000);
  });

  it("valida la cantidad entre 1 y 20", () => {
    const catalog = [product()];
    for (const qty of [0, 21, 1.5, -1]) {
      assert.throws(() => quote(catalog, [line("p-1", qty)]), /cantidad/);
    }
    assert.equal(quote(catalog, [line("p-1", 20)]).lines[0].qty, 20);
  });

  it("rechaza piezas inexistentes o ocultas", () => {
    assert.throws(() => quote([product()], [line("otra")]), /a la venta/);
    assert.throws(() => quote([product({ active: false })], [line()]), /a la venta/);
  });

  it("calcula subtotal, coste y total con envío a 49,99 €", () => {
    const result = quote([product({ priceCents: 4999, costCents: 1000 })], [line()]);
    assert.equal(result.subtotalCents, 4999);
    assert.equal(result.shippingCents, 490);
    assert.equal(result.totalCents, 5489);
    assert.equal(result.costCents, 1000);
  });

  it("no cobra envío a 50 € exactos sumando varias líneas", () => {
    const catalog = [product({ id: "a", priceCents: 2500 }), product({ id: "b", priceCents: 2500 })];
    const result = quote(catalog, [line("a"), line("b")]);
    assert.equal(result.subtotalCents, 5000);
    assert.equal(result.shippingCents, 0);
    assert.equal(result.totalCents, 5000);
  });

  it("multiplica por cantidad", () => {
    const result = quote([product({ priceCents: 1000, costCents: 400 })], [line("p-1", 3)]);
    assert.equal(result.subtotalCents, 3000);
    assert.equal(result.costCents, 1200);
  });
});

describe("margen", () => {
  it("calcula céntimos y porcentaje", () => {
    assert.equal(marginCents(4200, 1800), 2400);
    assert.equal(marginPercent(4200, 1800), 57);
  });

  it("devuelve 0 % con precio cero", () => {
    assert.equal(marginPercent(0, 100), 0);
  });

  it("admite margen negativo", () => {
    assert.equal(marginPercent(100, 150), -50);
  });
});
