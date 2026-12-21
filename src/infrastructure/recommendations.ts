import type { RecommendationSource } from "@/application/ports/recommendations";
import { createDemoStore } from "@/infrastructure/demo/demo-store";
import { createDemoRecommendations } from "@/infrastructure/demo/demo-recommendations";
import { supabaseConfigured } from "@/infrastructure/supabase/supabase-config";

/**
 * Fuente de «se compran juntos». Con Supabase usa la RPC `bought_together` (solo ids y un recuento,
 * sin datos de clientes); en la demo lo calcula con los pedidos locales.
 */
export function createRecommendationSource(): RecommendationSource {
  if (supabaseConfigured()) {
    return {
      async boughtTogether(productId) {
        const { supabase } = await import("@/infrastructure/supabase/supabase-client");
        const { data, error } = await supabase().rpc("bought_together", { p_product_id: productId, p_limit: 8 });
        if (error) return [];
        return ((data ?? []) as { product_id: string; together: number }[]).map((row) => ({
          productId: row.product_id,
          together: row.together,
        }));
      },
    };
  }
  return createDemoRecommendations(createDemoStore());
}
