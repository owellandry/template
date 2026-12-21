import type { ShopBackend } from "@/application/ports/shop-backend";
import { createImageStorageWithR2 } from "@/infrastructure/images/worker-image-storage";
import { createSupabaseAuditRepository } from "./supabase-audit-repository";
import { createSupabaseAuth } from "./supabase-auth";
import { createSupabaseBackupRepository } from "./supabase-backup-repository";
import { supabase } from "./supabase-client";
import { createSupabaseCustomerAccount } from "./supabase-customer-account";
import { createSupabaseCouponRepository } from "./supabase-coupon-repository";
import { createSupabaseImageStorage } from "./supabase-image-storage";
import { createSupabaseSettingsRepository } from "./supabase-settings-repository";
import { createSupabaseOrderRepository } from "./supabase-order-repository";
import { createSupabaseProductRepository } from "./supabase-product-repository";
import { createSupabaseSupplierRepository } from "./supabase-supplier-repository";
import { createSupabaseTeamRepository } from "./supabase-team-repository";

export function createSupabaseBackend(): ShopBackend {
  const products = createSupabaseProductRepository();
  const suppliers = createSupabaseSupplierRepository();
  const orders = createSupabaseOrderRepository();
  const coupons = createSupabaseCouponRepository();
  const settings = createSupabaseSettingsRepository();
  return {
    mode: "supabase",
    products,
    suppliers,
    orders,
    coupons,
    settings,
    // R2 (Worker) si está activado; si no, Supabase Storage.
    images: createImageStorageWithR2(createSupabaseImageStorage(), {
      getToken: async () => (await supabase().auth.getSession()).data.session?.access_token ?? null,
    }),
    auth: createSupabaseAuth(),
    audit: createSupabaseAuditRepository(),
    team: createSupabaseTeamRepository(),
    backup: createSupabaseBackupRepository({ products, suppliers, coupons, orders, settings }),
    customer: createSupabaseCustomerAccount(),
    async resetDemo() {
      throw new Error("Los datos reales no se restauran desde aquí.");
    },
  };
}
