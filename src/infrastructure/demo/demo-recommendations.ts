import type { RecommendationSource } from "@/application/ports/recommendations";
import { coPurchaseCounts } from "@/domain/catalog/recommend";
import type { DemoStore } from "./demo-store";

export function createDemoRecommendations(store: DemoStore): RecommendationSource {
  return {
    async boughtTogether(productId) {
      return coPurchaseCounts(store.read().orders, productId);
    },
  };
}
