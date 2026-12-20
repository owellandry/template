import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { quote } from "@/domain/pricing/pricing";
import {
  adjustStock,
  isLowStock,
  isSoldOut,
  maxQty,
  priceRange,
  stockProblem,
  variantLabel,
} from "@/domain/product/stock";
import type { ProductVariant } from "@/domain/product/product";
import { product } from "./helpers/fixtures";

const variant = (overrides: Partial<ProductVariant> = {}): ProductVariant => ({
  id: "v-1",
  size: "M",
  color: "Azul",
  supplierSku: "SKU-M-AZ",
  costCents: 500,
  priceCents: 2000,
  stock: 3,
  ...overrides,
});

describe("stock de una pieza", () => {
  it("sin control de stock se vende siempre", () => {
    assert.equal(stockProblem(product({ stock: null }), null, 20), null);
    assert.equal(isSoldOut(product({ stock: null })), false);
  });

  it("avisa de cuántas quedan", () => {
    const item = product({ stock: 2, name: "Jarra" });
    assert.equal(stockProblem(item, null, 2), null);
    assert.match(stockProblem(item, null, 3) ?? "", /Solo quedan 2 de «Jarra»/);
    assert.match(stockProblem(product({ stock: 1, name: "Jarra" }), null, 2) ?? "", /Solo queda 1/);
  });

  it("stock cero es agotado", () => {
    const item = product({ stock: 0, name: "Jarra" });
    assert.equal(isSoldOut(item), true);
    assert.match(stockProblem(item, null, 1) ?? "", /se ha agotado/);
  });

  it("el taller agotado manda sobre el stock", () => {
    const item = product({ stock: 9, supplierStock: "agotado" });
    assert.equal(isSoldOut(item), true);
    assert.match(stockProblem(item, null, 1) ?? "", /en el taller/);
  });

  it("detecta pocas unidades", () => {
    assert.equal(isLowStock(product({ stock: 3 })), true);
    assert.equal(isLowStock(product({ stock: 10 })), false);
    assert.equal(isLowStock(product({ stock: 0 })), false);
  });

  it("limita la cantidad que se puede pedir", () => {
    assert.equal(maxQty(product({ stock: null }), null), 20);
    assert.equal(maxQty(product({ stock: 4 }), null), 4);
    assert.equal(maxQty(product({ stock: 50 }), null), 20);
    assert.equal(maxQty(product({ stock: 0 }), null), 0);
  });
});

describe("stock de variantes", () => {
  const withVariants = product({
    name: "Camiseta",
    variants: [variant(), variant({ id: "v-2", size: "L", color: "", stock: 0, priceCents: 2500 })],
  });

  it("exige elegir variante", () => {
    assert.match(stockProblem(withVariants, null, 1) ?? "", /Elige talla y color/);
    assert.match(stockProblem(withVariants, "otra", 1) ?? "", /ya no está/);
  });

  it("comprueba el stock de la variante elegida", () => {
    assert.equal(stockProblem(withVariants, "v-1", 3), null);
    assert.match(stockProblem(withVariants, "v-1", 4) ?? "", /Solo quedan 3 de «Camiseta \(M · Azul\)»/);
    assert.match(stockProblem(withVariants, "v-2", 1) ?? "", /se ha agotado/);
  });

  it("solo está agotada si todas lo están", () => {
    assert.equal(isSoldOut(withVariants), false);
    assert.equal(isSoldOut(product({ variants: [variant({ stock: 0 })] })), true);
  });

  it("etiqueta y rango de precios", () => {
    assert.equal(variantLabel(variant()), "M · Azul");
    assert.equal(variantLabel(variant({ color: "" })), "M");
    assert.deepEqual(priceRange(withVariants), { min: 2000, max: 2500 });
  });
});

describe("descontar y devolver stock", () => {
  it("descuenta y devuelve sin tocar lo que no tiene control", () => {
    const items = [
      product({ id: "a", stock: 5 }),
      product({ id: "b", stock: null }),
      product({ id: "c", variants: [variant({ stock: 2 })] }),
    ];
    adjustStock(
      items,
      [
        { productId: "a", variantId: null, qty: 2 },
        { productId: "b", variantId: null, qty: 7 },
        { productId: "c", variantId: "v-1", qty: 1 },
      ],
      -1,
    );
    assert.equal(items[0].stock, 3);
    assert.equal(items[1].stock, null);
    assert.equal(items[2].variants[0].stock, 1);
    adjustStock(items, [{ productId: "a", variantId: null, qty: 2 }], 1);
    assert.equal(items[0].stock, 5);
  });

  it("no deja nada a medias si una línea no alcanza", () => {
    const items = [product({ id: "a", stock: 5 }), product({ id: "b", stock: 1, name: "Taza" })];
    assert.throws(
      () =>
        adjustStock(
          items,
          [
            { productId: "a", variantId: null, qty: 2 },
            { productId: "b", variantId: null, qty: 2 },
          ],
          -1,
        ),
      /Taza/,
    );
    assert.equal(items[0].stock, 5);
    assert.equal(items[1].stock, 1);
  });

  it("suma las líneas repetidas de la misma pieza", () => {
    const items = [product({ id: "a", stock: 3 })];
    assert.throws(
      () =>
        adjustStock(
          items,
          [
            { productId: "a", variantId: null, qty: 2 },
            { productId: "a", variantId: null, qty: 2 },
          ],
          -1,
        ),
      /Solo queda 1/,
    );
  });
});

describe("presupuesto con stock y variantes", () => {
  const catalog = [
    product({ id: "a", stock: 2, name: "Taza" }),
    product({ id: "v", name: "Camiseta", priceCents: 2000, variants: [variant(), variant({ id: "v-2", priceCents: 2500, stock: 5 })] }),
  ];

  it("rechaza pedir más de lo que hay", () => {
    assert.throws(() => quote(catalog, [{ productId: "a", qty: 3 }]), /Solo quedan 2/);
  });

  it("rechaza dos líneas que juntas superan el stock", () => {
    assert.throws(
      () =>
        quote(catalog, [
          { productId: "a", qty: 2 },
          { productId: "a", qty: 1 },
        ]),
      /Solo quedan 2/,
    );
  });

  it("usa el precio y el coste de la variante", () => {
    const result = quote(catalog, [{ productId: "v", variantId: "v-2", qty: 2 }]);
    assert.equal(result.subtotalCents, 5000);
    assert.equal(result.lines[0].variant?.id, "v-2");
    assert.equal(result.lines[0].unitPriceCents, 2500);
  });

  it("no deja comprar una pieza con variantes sin elegir una", () => {
    assert.throws(() => quote(catalog, [{ productId: "v", qty: 1 }]), /Elige talla y color/);
  });

  it("puede estimar sin comprobar el stock", () => {
    const result = quote(catalog, [{ productId: "a", qty: 5 }], undefined, { checkStock: false });
    assert.equal(result.subtotalCents, 12000);
  });
});
