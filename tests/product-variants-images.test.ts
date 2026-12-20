import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { normalizeProduct } from "@/domain/product/product-rules";
import { seedSuppliers } from "@/infrastructure/demo/seed";
import { productInput } from "./helpers/fixtures";

const normalize = (overrides = {}) => normalizeProduct(productInput(overrides), [], seedSuppliers);
const v = (overrides = {}) => ({ size: "M", color: "Azul", supplierSku: "", costCents: 500, priceCents: 2000, stock: 3, ...overrides });

describe("fotos de una pieza", () => {
  it("la primera foto es la portada", () => {
    const result = normalize({ images: ["https://x.test/a.png", "https://x.test/b.png"] });
    assert.equal(result.imageUrl, "https://x.test/a.png");
    assert.equal(result.images.length, 2);
  });

  it("sigue aceptando solo imageUrl", () => {
    const result = normalize({ imageUrl: "https://x.test/a.png" });
    assert.deepEqual(result.images, ["https://x.test/a.png"]);
  });

  it("quita repetidas y limita a 8", () => {
    assert.equal(normalize({ images: ["https://x.test/a.png", "https://x.test/a.png"] }).images.length, 1);
    const many = Array.from({ length: 9 }, (_, i) => `https://x.test/${i}.png`);
    assert.throws(() => normalize({ images: many }), /Máximo 8/);
  });

  it("acepta fotos subidas en data URL y rechaza otros esquemas", () => {
    assert.equal(normalize({ images: ["data:image/png;base64,iVBORw0KGgo="] }).images.length, 1);
    assert.throws(() => normalize({ images: ["javascript:alert(1)"] }), /URL http/);
    assert.throws(() => normalize({ images: ["data:text/html;base64,AAAA"] }), /URL http/);
  });
});

describe("variantes de una pieza", () => {
  it("normaliza y pone el precio de la más barata", () => {
    const result = normalize({
      supplierSku: "BL-CAMI",
      variants: [v({ size: "L", priceCents: 2500 }), v({ size: "M", priceCents: 1800, costCents: 400 })],
    });
    assert.equal(result.variants.length, 2);
    assert.equal(result.priceCents, 1800);
    assert.equal(result.costCents, 400);
    assert.equal(result.variants[0].supplierSku, "BL-CAMI-1");
    assert.equal(result.stock, null);
  });

  it("rechaza variantes sin talla ni color, repetidas o con precio cero", () => {
    assert.throws(() => normalize({ variants: [v({ size: "", color: "" })] }), /talla o color/);
    assert.throws(() => normalize({ variants: [v(), v({ size: "m", color: "azul" })] }), /repetida/);
    assert.throws(() => normalize({ variants: [v({ priceCents: 0 })] }), /mayor que cero/);
  });

  it("valida el stock", () => {
    assert.equal(normalize({ stock: 4 }).stock, 4);
    assert.equal(normalize({ stock: null }).stock, null);
    assert.throws(() => normalize({ stock: -1 }), /entero/);
    assert.throws(() => normalize({ variants: [v({ stock: 1.5 })] }), /entero/);
  });
});
