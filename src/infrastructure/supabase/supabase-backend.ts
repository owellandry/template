import type { ShopBackend } from "@/application/ports/shop-backend";
import { createSupabaseAuth } from "./supabase-auth";
import { createSupabaseOrderRepository } from "./supabase-order-repository";
import { createSupabaseProductRepository } from "./supabase-product-repository";
import { createSupabaseSupplierRepository } from "./supabase-supplier-repository";

export function createSupabaseBackend(): ShopBackend {
  return {
    mode: "supabase",
    products: createSupabaseProductRepository(),
    suppliers: createSupabaseSupplierRepository(),
    orders: createSupabaseOrderRepository(),
    auth: createSupabaseAuth(),
    async resetDemo() {
      throw new Error("Los datos reales no se restauran desde aquí.");
    },
  };
}
