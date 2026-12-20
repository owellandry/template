import type { AuthGateway } from "./auth-gateway";
import type { OrderRepository } from "./order-repository";
import type { ProductRepository } from "./product-repository";
import type { SupplierRepository } from "./supplier-repository";

export type ShopMode = "demo" | "supabase";

export type ShopBackend = {
  mode: ShopMode;
  products: ProductRepository;
  suppliers: SupplierRepository;
  orders: OrderRepository;
  auth: AuthGateway;
  resetDemo: () => Promise<void>;
};
