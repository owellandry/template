import type { ShopBackend } from "@/application/ports/shop-backend";
import { supabaseConfigured } from "./supabase/supabase-config";

/**
 * El backend se carga bajo demanda: quien usa la demo no descarga el cliente
 * de Supabase, y viceversa.
 */
export async function createShopBackend(): Promise<ShopBackend> {
  if (supabaseConfigured()) {
    const { createSupabaseBackend } = await import("./supabase/supabase-backend");
    return createSupabaseBackend();
  }
  const { createDemoBackend } = await import("./demo/demo-backend");
  return createDemoBackend();
}
