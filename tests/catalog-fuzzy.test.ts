import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { editDistance, fuzzyScore, termSimilarity, trigramSimilarity, trigrams } from "@/domain/catalog/fuzzy";
import { searchProducts, type CatalogQuery } from "@/domain/catalog/search";
import { product } from "./helpers/fixtures";

const query = (q: string, overrides: Partial<CatalogQuery> = {}): CatalogQuery => ({
  q,
  category: "",
  minCents: null,
  maxCents: null,
  sort: "novedad",
  page: 1,
  ...overrides,
});

const catalog = [
  product({ id: "a", name: "Lámpara de mesa", description: "Lámpara de arcilla hecha a mano en el taller.", category: "Hogar", createdAt: "2026-12-01T00:00:00Z" }),
  product({ id: "b", name: "Taza verde", description: "Taza esmaltada de cerámica verde oliva.", category: "Cocina", createdAt: "2026-12-03T00:00:00Z" }),
  product({ id: "c", name: "Cuaderno de lino", description: "Cuaderno cosido a mano con tapas de lino.", category: "Papelería", createdAt: "2026-12-02T00:00:00Z" }),
];

describe("búsqueda tolerante", () => {
  it("distancia de edición con transposiciones y corte", () => {
    assert.equal(editDistance("lampara", "lampara"), 0);
    assert.equal(editDistance("lampra", "lampara"), 1);
    assert.equal(editDistance("lmapara", "lampara"), 1);
    assert.equal(editDistance("abc", "xyzxyz", 2), 3);
  });

  it("trigramas y similitud", () => {
    assert.deepEqual([...trigrams("casa")], ["  c", " ca", "cas", "asa", "sa "]);
    assert.equal(trigramSimilarity("casa", "casa"), 1);
    assert.ok(trigramSimilarity("casa", "xxxx") < 0.1);
  });

  it("puntúa términos: exacto, prefijo, errata y nada", () => {
    assert.equal(termSimilarity("taza", "taza"), 1);
    assert.equal(termSimilarity("laz", "lazo"), 0.95);
    assert.ok(termSimilarity("tazza", "taza") > 0.7);
    assert.equal(termSimilarity("xyz", "taza"), 0);
    assert.equal(termSimilarity("ab", "abc"), 0);
  });

  it("todas las palabras tienen que casar con algo", () => {
    assert.ok(fuzzyScore("Lámpara de mesa", "lampra mesa") > 0.7);
    assert.equal(fuzzyScore("Lámpara de mesa", "lampra silla"), 0);
    assert.equal(fuzzyScore("Lámpara", ""), 0);
  });

  it("la búsqueda existente cae a resultados aproximados solo si no hay exactos", () => {
    const typo = searchProducts(catalog, query("lampra"));
    assert.equal(typo.approximate, true);
    assert.deepEqual(typo.items.map((p) => p.id), ["a"]);
    assert.deepEqual(searchProducts(catalog, query("tasa verde")).items.map((p) => p.id), ["b"]);
    assert.deepEqual(searchProducts(catalog, query("cuadreno")).items.map((p) => p.id), ["c"]);

    const exact = searchProducts(catalog, query("taza"));
    assert.equal(exact.approximate, false);
    assert.deepEqual(exact.items.map((p) => p.id), ["b"]);

    const none = searchProducts(catalog, query("zzzzzz"));
    assert.equal(none.total, 0);
    assert.equal(none.approximate, false);
  });

  it("los filtros siguen valiendo en modo aproximado", () => {
    assert.equal(searchProducts(catalog, query("lampra", { category: "Cocina" })).total, 0);
  });
});
