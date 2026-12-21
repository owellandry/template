import type { AiBinding } from "./env";
import { json } from "./http";
import type { Handler } from "./router";
import { anonClient } from "./supabase";
import type { EmbeddingProvider } from "../src/application/ports/embedding-provider";
import { productEmbeddingText, rankBySimilarity, type EmbeddableProduct } from "../src/domain/catalog/semantic";

export const DEFAULT_EMBEDDING_MODEL = "@cf/baai/bge-m3";
const MAX_QUERY = 100;
const MAX_PRODUCTS = 300;
const BATCH = 50;

/** Adaptador de Workers AI: pide los vectores al modelo de embeddings (`{ data: number[][] }`). */
export function createWorkersAiEmbeddings(ai: AiBinding, model = DEFAULT_EMBEDDING_MODEL): EmbeddingProvider {
  return {
    async embed(texts) {
      const out: number[][] = [];
      for (let i = 0; i < texts.length; i += BATCH) {
        const result = (await ai.run(model, { text: texts.slice(i, i + BATCH) })) as { data?: unknown };
        const data = result?.data;
        const chunk = texts.slice(i, i + BATCH);
        if (!Array.isArray(data) || data.length !== chunk.length || !data.every((row) => Array.isArray(row))) {
          throw new Error("Workers AI devolvió embeddings con un formato inesperado.");
        }
        out.push(...(data as number[][]));
      }
      return out;
    },
  };
}

// Vectores de piezas ya calculados en este isolate (la clave incluye el texto: si cambia, se recalcula).
const vectorCache = new Map<string, number[]>();
const CACHE_LIMIT = 2000;

/** Ordena el catálogo por parecido semántico con la consulta. Función pura sobre el puerto. */
export async function semanticOrder(
  provider: EmbeddingProvider,
  query: string,
  products: EmbeddableProduct[],
  cache: Map<string, number[]> = vectorCache,
): Promise<{ id: string; score: number }[]> {
  const texts = products.map((product) => productEmbeddingText(product));
  const missing = texts.filter((text) => !cache.has(text));
  const unique = [...new Set(missing)];
  const [queryVector, ...vectors] = await provider.embed([query, ...unique]);
  if (!queryVector) throw new Error("Sin vector para la consulta.");
  if (cache.size + unique.length > CACHE_LIMIT) cache.clear();
  unique.forEach((text, index) => {
    const vector = vectors[index];
    if (vector) cache.set(text, vector);
  });
  const items = products.flatMap((product, index) => {
    const vector = cache.get(texts[index] as string);
    return vector ? [{ id: product.id, vector }] : [];
  });
  return rankBySimilarity(queryVector, items);
}

type ProductRow = { id: string; name: string; category: string; description: string };

/**
 * GET /api/search?q=texto → `{ enabled, ids }` con las piezas ordenadas por parecido semántico.
 * Sin el binding `AI` (o sin Supabase) responde `enabled: false` y la tienda sigue con su búsqueda normal.
 */
export const searchEndpoint: Handler = async (ctx) => {
  const { env, url, fetchFn } = ctx;
  if (!env.AI) return json({ enabled: false, ids: [] });
  const q = (url.searchParams.get("q") ?? "").trim().slice(0, MAX_QUERY);
  if (q.length < 2) return json({ enabled: true, ids: [] });
  const db = await anonClient(env, fetchFn);
  if (!db) return json({ enabled: true, ids: [], reason: "sin_catalogo" });
  const products = await db.select<ProductRow>(
    "products",
    `select=id,name,category,description&active=eq.true&archived=eq.false&limit=${MAX_PRODUCTS}`,
  );
  try {
    const provider = createWorkersAiEmbeddings(env.AI, env.AI_EMBEDDING_MODEL || DEFAULT_EMBEDDING_MODEL);
    const ranked = await semanticOrder(provider, q, products);
    return json({ enabled: true, ids: ranked.map((entry) => entry.id) });
  } catch (error) {
    ctx.log.log("warn", "search_ai_failed", { message: error instanceof Error ? error.message : "desconocido" });
    // Si el modelo falla, la tienda sigue con la búsqueda normal.
    return json({ enabled: false, ids: [], reason: "ia_no_disponible" });
  }
};
