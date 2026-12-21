import type { ShopBackend } from "@/application/ports/shop-backend";
import { createSupabaseAuth } from "./supabase-auth";
import { createSupabaseCustomerAccount } from "./supabase-customer-account";
import { createSupabaseCouponRepository } from "./supabase-coupon-repository";
import { createSupabaseImageStorage } from "./supabase-image-storage";
import { createSupabaseSettingsRepository } from "./supabase-settings-repository";
import { createSupabaseOrderRepository } from "./supabase-order-repository";
import { createSupabaseProductRepository } from "./supabase-product-repository";
import { createSupabaseSupplierRepository } from "./supabase-supplier-repository";

export function createSupabaseBackend(): ShopBackend {
  return {
    mode: "supabase",
    products: createSupabaseProductRepository(),
    suppliers: createSupabaseSupplierRepository(),
    orders: createSupabaseOrderRepository(),
    coupons: createSupabaseCouponRepository(),
    settings: createSupabaseSettingsRepository(),
    images: createSupabaseImageStorage(),
    auth: createSupabaseAuth(),
    customer: createSupabaseCustomerAccount(),
    async resetDemo() {
      throw new Error("Los datos reales no se restauran desde aquí.");
    },
  };
}
