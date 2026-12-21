import type { TogetherEntry } from "@/domain/catalog/recommend";

/** Datos de «se compran juntos» de una pieza: la demo los calcula de los pedidos, Supabase con una RPC agregada. */
export type RecommendationSource = {
  boughtTogether: (productId: string) => Promise<TogetherEntry[]>;
};
