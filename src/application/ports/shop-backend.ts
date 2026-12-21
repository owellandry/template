import type { AuditRepository } from "./audit-repository";
import type { AuthGateway } from "./auth-gateway";
import type { BackupRepository } from "./backup-repository";
import type { CustomerAccount } from "./customer-account";
import type { CouponRepository } from "./coupon-repository";
import type { ImageStorage } from "./image-storage";
import type { OrderRepository } from "./order-repository";
import type { ProductRepository } from "./product-repository";
import type { SettingsRepository } from "./settings-repository";
import type { SupplierRepository } from "./supplier-repository";
import type { TeamRepository } from "./team-repository";

export type ShopMode = "demo" | "supabase";

export type ShopBackend = {
  mode: ShopMode;
  products: ProductRepository;
  suppliers: SupplierRepository;
  orders: OrderRepository;
  coupons: CouponRepository;
  settings: SettingsRepository;
  images: ImageStorage;
  auth: AuthGateway;
  audit: AuditRepository;
  team: TeamRepository;
  backup: BackupRepository;
  /** Cuentas de cliente (opcionales). */
  customer: CustomerAccount;
  resetDemo: () => Promise<void>;
};
