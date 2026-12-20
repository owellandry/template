import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  PAGE_SIZE,
  matchesQuery,
  normalizeSearch,
  queryFromParams,
  relatedProducts,
  searchProducts,
  withParam,
  type CatalogQuery,
} from "@/domain/catalog/search";
import { product } from "./helpers/fixtures";

const query = (overrides: Partial<CatalogQuery> = {}): CatalogQuery => ({
  q: "",
  category: "",
  minCents: null,
  maxCents: null,
  sort: "novedad",
  page: 1,
  ...overrides,
});

const catalog = [
  product({ id: "a", name: "Lámpara de mesa", category: "Hogar", priceCents: 4200, createdAt: "2026-12-01T00:00:00Z", slug: "a" }),
  product({ id: "b", name: "Taza verde", category: "Cocina", priceCents: 1800, createdAt: "2026-12-03T00:00:00Z", slug: "b" }),
  product({ id: "c", name: "Cuaderno de lino", category: "Papelería", priceCents: 1400, createdAt: "2026-12-02T00:00:00Z", slug: "c" }),
  product({ id: "d", name: "Oculta", active: false, slug: "d" }),
];

const ids = (page: { items: { id: string }[] }) => page.items.map((item) => item.id);

describe("búsqueda de catálogo", () => {
  it("ignora tildes y mayúsculas", () => {
    assert.equal(normalizeSearch("  LÁMPARA  Ñandú "), "lampara nandu");
    assert.equal(matchesQuery(catalog[0], "lampara"), true);
    assert.equal(matchesQuery(catalog[0], "LÁMPARA MESA"), true);
    assert.equal(matchesQuery(catalog[0], "taza"), false);
  });

  it("busca también en las variantes", () => {
    const shirt = product({
      name: "Camiseta",
      variants: [{ id: "v", size: "XL", color: "Azúl marino", supplierSku: "S", costCents: 1, priceCents: 1000, stock: 1 }],
    });
    assert.equal(matchesQuery(shirt, "azul xl"), true);
  });

  it("no muestra piezas ocultas", () => {
    assert.deepEqual(ids(searchProducts(catalog, query())).sort(), ["a", "b", "c"]);
  });

  it("filtra por categoría y rango de precio", () => {
    assert.deepEqual(ids(searchProducts(catalog, query({ category: "Cocina" }))), ["b"]);
    assert.deepEqual(ids(searchProducts(catalog, query({ minCents: 1500, maxCents: 4200, sort: "precio_asc" }))), ["b", "a"]);
  });

  it("ordena por precio, nombre y novedad", () => {
    assert.deepEqual(ids(searchProducts(catalog, query({ sort: "precio_asc" }))), ["c", "b", "a"]);
    assert.deepEqual(ids(searchProducts(catalog, query({ sort: "precio_desc" }))), ["a", "b", "c"]);
    assert.deepEqual(ids(searchProducts(catalog, query({ sort: "nombre" }))), ["c", "a", "b"]);
    assert.deepEqual(ids(searchProducts(catalog, query({ sort: "novedad" }))), ["b", "c", "a"]);
  });

  it("pagina y ajusta páginas fuera de rango", () => {
    const many = Array.from({ length: PAGE_SIZE + 3 }, (_, i) =>
      product({ id: `p${i}`, slug: `p${i}`, name: `Pieza ${String(i).padStart(2, "0")}`, createdAt: `2026-12-01T00:00:${String(i).padStart(2, "0")}Z` }),
    );
    const first = searchProducts(many, query({ sort: "nombre" }));
    assert.equal(first.items.length, PAGE_SIZE);
    assert.equal(first.pages, 2);
    assert.equal(first.total, PAGE_SIZE + 3);
    const second = searchProducts(many, query({ sort: "nombre", page: 2 }));
    assert.equal(second.items.length, 3);
    assert.equal(searchProducts(many, query({ page: 99 })).page, 2);
    assert.equal(searchProducts([], query()).pages, 1);
  });
});

describe("estado del catálogo en la URL", () => {
  it("lee los parámetros con valores por defecto", () => {
    const parsed = queryFromParams(new URLSearchParams("q=taza&categoria=Cocina&precio_min=5&precio_max=20,5&orden=precio_desc&pagina=3"));
    assert.deepEqual(parsed, { q: "taza", category: "Cocina", minCents: 500, maxCents: 2050, sort: "precio_desc", page: 3 });
    const empty = queryFromParams(new URLSearchParams("orden=raro&pagina=-2&precio_max=abc"));
    assert.equal(empty.sort, "novedad");
    assert.equal(empty.page, 1);
    assert.equal(empty.maxCents, null);
  });

  it("al cambiar un filtro vuelve a la página 1", () => {
    const next = withParam(new URLSearchParams("q=a&pagina=4"), "categoria", "Hogar");
    assert.equal(next.get("pagina"), null);
    assert.equal(next.get("categoria"), "Hogar");
    assert.equal(withParam(next, "pagina", "2").get("pagina"), "2");
    assert.equal(withParam(next, "categoria", "").has("categoria"), false);
    assert.equal(withParam(new URLSearchParams("orden=nombre"), "orden", "novedad").has("orden"), false);
  });
});

describe("relacionados", () => {
  it("prefiere la misma categoría y no se incluye a sí misma", () => {
    const base = product({ id: "x", category: "Hogar", supplierId: "s1" });
    const others = [
      product({ id: "y", category: "Hogar", supplierId: "s9" }),
      product({ id: "z", category: "Cocina", supplierId: "s9" }),
      product({ id: "w", category: "Cocina", supplierId: "s1" }),
      product({ id: "off", category: "Hogar", active: false }),
    ];
    assert.deepEqual(
      relatedProducts(base, [base, ...others]).map((item) => item.id),
      ["y", "w"],
    );
    assert.equal(relatedProducts(base, [base, ...others], 1).length, 1);
  });
});
