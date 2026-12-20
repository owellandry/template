import type { ShopBackend } from "@/application/ports/shop-backend";
import { createDemoAuth } from "./demo-auth";
import { createDemoOrderRepository } from "./demo-order-repository";
import { createDemoProductRepository } from "./demo-product-repository";
import { createDemoStore, currentSeed, openStorage } from "./demo-store";
import { createDemoSupplierRepository } from "./demo-supplier-repository";
import { freshDb } from "./seed";

export function createDemoBackend(): ShopBackend {
  const store = createDemoStore();
  return {
    mode: "demo",
    products: createDemoProductRepository(store),
    suppliers: createDemoSupplierRepository(store),
    orders: createDemoOrderRepository(store),
    auth: createDemoAuth(openStorage()),
    async resetDemo() {
      store.write(freshDb(currentSeed()));
    },
  };
}
