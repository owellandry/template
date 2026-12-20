import type { AuthGateway } from "./auth-gateway";
import type { CouponRepository } from "./coupon-repository";
import type { ImageStorage } from "./image-storage";
import type { OrderRepository } from "./order-repository";
import type { ProductRepository } from "./product-repository";
import type { SettingsRepository } from "./settings-repository";
import type { SupplierRepository } from "./supplier-repository";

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
  resetDemo: () => Promise<void>;
};
