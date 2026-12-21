import type { Product } from "@/domain/product/product";
import { foldText } from "@/domain/shipping/shipping";
import { fuzzyScore } from "./fuzzy";

export type SortKey = "novedad" | "precio_asc" | "precio_desc" | "nombre";

export const sortLabels: Record<SortKey, string> = {
  novedad: "Novedades",
  precio_asc: "Precio: de menor a mayor",
  precio_desc: "Precio: de mayor a menor",
  nombre: "Nombre (A-Z)",
};

export const PAGE_SIZE = 12;

export type CatalogQuery = {
  q: string;
  category: string;
  /** Precios en céntimos. `null` = sin límite. */
  minCents: number | null;
  maxCents: number | null;
  sort: SortKey;
  page: number;
};

export type CatalogPage = {
  /** `true` si no había coincidencias exactas y se muestran resultados aproximados (búsqueda tolerante). */
  approximate?: boolean;
  items: Product[];
  total: number;
  page: number;
  pages: number;
};

export function isSortKey(value: unknown): value is SortKey {
  return typeof value === "string" && value in sortLabels;
}

/** Texto en minúsculas y sin tildes. */
export function normalizeSearch(value: string): string {
  return foldText(value).replace(/\s+/g, " ");
}

/** Todas las palabras de la búsqueda tienen que aparecer (en nombre, categoría, descripción o variantes). */
export function matchesQuery(product: Product, query: string): boolean {
  const terms = normalizeSearch(query).split(" ").filter(Boolean);
  if (terms.length === 0) return true;
  const haystack = normalizeSearch(
    [
      product.name,
      product.category,
      product.description,
      ...product.variants.flatMap((variant) => [variant.size, variant.color]),
    ].join(" "),
  );
  return terms.every((term) => haystack.includes(term));
}

/** Texto en el que busca la búsqueda: nombre, categoría, descripción y variantes. */
function searchableText(product: Product): string {
  return [product.name, product.category, product.description, ...product.variants.flatMap((variant) => [variant.size, variant.color])].join(" ");
}

/** Puntuación tolerante a erratas (0 = no casa). Ver `fuzzyScore`. */
export function fuzzyMatchScore(product: Product, query: string): number {
  // El nombre pesa más que el resto del texto.
  return Math.max(fuzzyScore(product.name, query), fuzzyScore(searchableText(product), query) * 0.9);
}

export function sortProducts(products: Product[], sort: SortKey): Product[] {
  const copy = [...products];
  if (sort === "precio_asc") return copy.sort((a, b) => a.priceCents - b.priceCents);
  if (sort === "precio_desc") return copy.sort((a, b) => b.priceCents - a.priceCents);
  if (sort === "nombre") return copy.sort((a, b) => a.name.localeCompare(b.name, "es"));
  return copy.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export function searchProducts(products: Product[], query: CatalogQuery, pageSize = PAGE_SIZE): CatalogPage {
  const filtered = products.filter((product) => {
    if (!product.active) return false;
    if (query.category && product.category !== query.category) return false;
    if (query.minCents !== null && product.priceCents < query.minCents) return false;
    if (query.maxCents !== null && product.priceCents > query.maxCents) return false;
    return true;
  });
  let matching = filtered.filter((product) => matchesQuery(product, query.q));
  let approximate = false;
  let sorted: Product[];
  if (matching.length === 0 && normalizeSearch(query.q).length >= 3) {
    // Sin coincidencias exactas: se prueba con la búsqueda tolerante a erratas («lampra» → «Lámpara»).
    const scored = filtered
      .map((product) => ({ product, score: fuzzyMatchScore(product, query.q) }))
      .filter((entry) => entry.score > 0);
    approximate = scored.length > 0;
    matching = scored.map((entry) => entry.product);
    const byScore = new Map(scored.map((entry) => [entry.product.id, entry.score]));
    // Con el orden por defecto manda el parecido; si el usuario elige otro orden, se respeta.
    sorted =
      query.sort === "novedad"
        ? [...matching].sort((a, b) => (byScore.get(b.id) ?? 0) - (byScore.get(a.id) ?? 0) || b.createdAt.localeCompare(a.createdAt))
        : sortProducts(matching, query.sort);
  } else {
    sorted = sortProducts(matching, query.sort);
  }
  const pages = Math.max(1, Math.ceil(sorted.length / pageSize));
  const page = Math.min(Math.max(1, Math.floor(query.page) || 1), pages);
  return {
    approximate,
    items: sorted.slice((page - 1) * pageSize, page * pageSize),
    total: sorted.length,
    page,
    pages,
  };
}

function euroParam(value: string | null): number | null {
  if (value === null || value.trim() === "") return null;
  const parsed = Number(value.replace(",", "."));
  if (!Number.isFinite(parsed) || parsed < 0) return null;
  return Math.round(parsed * 100);
}

/** Lee el estado del catálogo de la URL (`?q=&categoria=&precio_min=&precio_max=&orden=&pagina=`). */
export function queryFromParams(params: URLSearchParams): CatalogQuery {
  const sort = params.get("orden");
  const page = Number(params.get("pagina"));
  return {
    q: params.get("q") ?? "",
    category: params.get("categoria") ?? "",
    minCents: euroParam(params.get("precio_min")),
    maxCents: euroParam(params.get("precio_max")),
    sort: isSortKey(sort) ? sort : "novedad",
    page: Number.isInteger(page) && page > 0 ? page : 1,
  };
}

/** Cambia un parámetro; al cambiar un filtro vuelve a la primera página. */
export function withParam(params: URLSearchParams, key: string, value: string): URLSearchParams {
  const next = new URLSearchParams(params);
  if (value) next.set(key, value);
  else next.delete(key);
  if (key !== "pagina") next.delete("pagina");
  if (key === "orden" && value === "novedad") next.delete("orden");
  return next;
}

/** Piezas parecidas: misma categoría primero, luego mismo proveedor, luego las destacadas. */
export function relatedProducts(product: Product, products: Product[], limit = 4): Product[] {
  const score = (other: Product) =>
    (other.category === product.category ? 4 : 0) +
    (other.supplierId === product.supplierId ? 2 : 0) +
    (other.featured ? 1 : 0);
  return products
    .filter((other) => other.id !== product.id && other.active)
    .map((other) => ({ other, points: score(other) }))
    .filter((entry) => entry.points >= 2)
    .sort((a, b) => b.points - a.points || b.other.createdAt.localeCompare(a.other.createdAt))
    .slice(0, limit)
    .map((entry) => entry.other);
}
