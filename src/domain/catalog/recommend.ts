import type { Product } from "@/domain/product/product";

/** Lo mínimo de un pedido para contar compras conjuntas. */
export type OrderForRecommendation = {
  status: string;
  items: { productId: string }[];
};

export type TogetherEntry = { productId: string; together: number };

const EXCLUDED_STATUSES = new Set(["cancelado", "reembolsado"]);

/**
 * Co-ocurrencia: de cada pedido (sin cancelar ni reembolsar) que contiene `productId`, cuenta las otras
 * piezas distintas que iban en él. Cada pedido suma una vez por pieza. Orden: más veces juntas primero
 * y, a igualdad, por id para que el resultado sea estable.
 */
export function coPurchaseCounts(orders: OrderForRecommendation[], productId: string): TogetherEntry[] {
  const counts = new Map<string, number>();
  for (const order of orders) {
    if (EXCLUDED_STATUSES.has(order.status)) continue;
    const ids = new Set(order.items.map((item) => item.productId));
    if (!ids.has(productId)) continue;
    for (const id of ids) {
      if (id !== productId) counts.set(id, (counts.get(id) ?? 0) + 1);
    }
  }
  return [...counts.entries()]
    .map(([id, together]) => ({ productId: id, together }))
    .sort((a, b) => b.together - a.together || a.productId.localeCompare(b.productId));
}

/** Piezas «se compran juntos»: las del recuento que existen, están activas y no archivadas. */
export function boughtTogether(entries: TogetherEntry[], products: Product[], productId: string, limit = 4): Product[] {
  const byId = new Map(products.map((product) => [product.id, product]));
  const out: Product[] = [];
  for (const entry of entries) {
    const found = byId.get(entry.productId);
    if (!found || found.id === productId || !found.active || found.archived) continue;
    out.push(found);
    if (out.length >= limit) break;
  }
  return out;
}
