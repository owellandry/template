import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { normalizeProduct } from "@/domain/product/product-rules";
import { seedProducts, seedSuppliers } from "@/infrastructure/demo/seed";
import { productInput } from "./helpers/fixtures";

const normalize = (overrides = {}, existing = seedProducts) =>
  normalizeProduct(productInput(overrides), existing, seedSuppliers);

describe("reglas de producto", () => {
  it("normaliza espacios, color y enlace", () => {
    const result = normalize({ name: "  Jarra de barro  " });
    assert.equal(result.name, "Jarra de barro");
    assert.equal(result.slug, "jarra-de-barro");
    assert.equal(result.swatch, "#c45c26");
    assert.equal(result.id, "");
  });

  it("genera un enlace único si ya existe", () => {
    const taken = seedProducts[0];
    const result = normalize({ name: taken.name });
    assert.equal(result.slug, `${taken.slug}-2`);
  });

  it("al editar no choca con su propio enlace", () => {
    const current = seedProducts[0];
    const result = normalize({ id: current.id, name: current.name });
    assert.equal(result.slug, current.slug);
  });

  const invalid: [string, object, RegExp][] = [
    ["nombre corto", { name: "a" }, /nombre/],
    ["proveedor desconocido", { supplierId: "nope" }, /proveedor/],
    ["descripción corta", { description: "corta" }, /Describe/],
    ["categoría vacía", { category: " " }, /categoría/],
    ["SKU vacío", { supplierSku: "" }, /SKU/],
    ["precio cero", { priceCents: 0 }, /precio/],
    ["precio decimal", { priceCents: 10.5 }, /precio/],
    ["coste negativo", { costCents: -1 }, /coste/],
    ["entrega de 0 días", { leadDays: 0 }, /días/],
    ["entrega de 91 días", { leadDays: 91 }, /días/],
    ["color mal escrito", { swatch: "rojo" }, /color/],
    ["dibujo desconocido", { motif: "dragon" }, /dibujo/],
    ["stock inválido", { supplierStock: "mucho" }, /stock/],
    ["foto no http", { imageUrl: "ftp://x.test/a.png" }, /URL/],
  ];
  for (const [name, overrides, message] of invalid) {
    it(`rechaza ${name}`, () => {
      assert.throws(() => normalize(overrides), message);
    });
  }

  it("acepta coste cero y foto https", () => {
    const result = normalize({ costCents: 0, imageUrl: " https://x.test/a.png " });
    assert.equal(result.costCents, 0);
    assert.equal(result.imageUrl, "https://x.test/a.png");
  });
});
