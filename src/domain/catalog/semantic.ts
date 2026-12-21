/** Funciones puras de la búsqueda semántica: texto a embeber, similitud coseno y ranking. */

export type EmbeddableProduct = { id: string; name: string; category: string; description: string };

export type RankedId = { id: string; score: number };

/** Texto que se convierte en vector para una pieza (corto, para no gastar tokens). */
export function productEmbeddingText(product: EmbeddableProduct): string {
  return `${product.name}. ${product.category}. ${product.description}`.slice(0, 400);
}

export function cosineSimilarity(a: number[], b: number[]): number {
  if (a.length === 0 || a.length !== b.length) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i += 1) {
    const x = a[i] as number;
    const y = b[i] as number;
    dot += x * y;
    normA += x * x;
    normB += y * y;
  }
  return normA === 0 || normB === 0 ? 0 : dot / Math.sqrt(normA * normB);
}

/** Ordena por parecido con la consulta y descarta lo que no llega al umbral. */
export function rankBySimilarity(
  queryVector: number[],
  items: { id: string; vector: number[] }[],
  options: { minScore?: number; limit?: number } = {},
): RankedId[] {
  const { minScore = 0.2, limit = 12 } = options;
  return items
    .map((item) => ({ id: item.id, score: cosineSimilarity(queryVector, item.vector) }))
    .filter((entry) => entry.score >= minScore)
    .sort((a, b) => b.score - a.score || a.id.localeCompare(b.id))
    .slice(0, limit);
}

/** Pone primero las piezas de `ids` (en ese orden) y deja el resto detrás, sin repetir ni perder ninguna. */
export function reorderByIds<T extends { id: string }>(items: T[], ids: string[]): T[] {
  const byId = new Map(items.map((item) => [item.id, item]));
  const placed = new Set<string>();
  const first: T[] = [];
  for (const id of ids) {
    const item = byId.get(id);
    if (item && !placed.has(id)) {
      placed.add(id);
      first.push(item);
    }
  }
  return [...first, ...items.filter((item) => !placed.has(item.id))];
}
