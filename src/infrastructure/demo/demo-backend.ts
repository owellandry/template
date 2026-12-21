import type { CouponRepository } from "@/application/ports/coupon-repository";
import type { ProductRepository } from "@/application/ports/product-repository";
import type { ShopBackend } from "@/application/ports/shop-backend";
import type { SupplierRepository } from "@/application/ports/supplier-repository";
import type { Coupon, CouponInput } from "@/domain/coupon/coupon";
import type { Product, ProductInput } from "@/domain/product/product";
import type { Supplier, SupplierInput } from "@/domain/supplier/supplier";
import { auditedSettings, createDemoAuditLog, createDemoAuditRepository, demoActor, withAudit } from "./demo-audit";
import { createDemoAuth } from "./demo-auth";
import { createDemoBackupRepository } from "./demo-backup";
import { createDemoTeamRepository } from "./demo-team";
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
  const storage = openStorage();
  const log = createDemoAuditLog(storage);
  const actor = demoActor(storage);
  return {
    mode: "demo",
    products: withAudit<Product, ProductInput, ProductRepository>(createDemoProductRepository(store), "product", (item) => item.name, log, actor),
    suppliers: withAudit<Supplier, SupplierInput, SupplierRepository>(createDemoSupplierRepository(store), "supplier", (item) => item.name, log, actor),
    orders: createDemoOrderRepository(store),
    coupons: withAudit<Coupon, CouponInput, CouponRepository>(createDemoCouponRepository(store), "coupon", (item) => item.code, log, actor),
    settings: auditedSettings(createDemoSettingsRepository(store), log, actor),
    images: createDemoImageStorage(),
    auth: createDemoAuth(storage),
    audit: createDemoAuditRepository(log),
    team: createDemoTeamRepository(storage, log),
    backup: createDemoBackupRepository(store),
    customer: createDemoCustomerAccount(storage, store),
    async resetDemo() {
      store.write(freshDb(currentSeed()));
      log.clear();
    },
  };
}
