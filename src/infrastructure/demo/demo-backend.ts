import type { ShopBackend } from "@/application/ports/shop-backend";
import { createDemoAuth } from "./demo-auth";
import { createDemoCustomerAccount } from "./demo-customer-account";
import { createDemoCouponRepository } from "./demo-coupon-repository";
import { createDemoImageStorage } from "./demo-image-storage";
import { createDemoSettingsRepository } from "./demo-settings-repository";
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
    coupons: createDemoCouponRepository(store),
    settings: createDemoSettingsRepository(store),
    images: createDemoImageStorage(),
    auth: createDemoAuth(openStorage()),
    customer: createDemoCustomerAccount(openStorage(), store),
    async resetDemo() {
      store.write(freshDb(currentSeed()));
    },
  };
}
