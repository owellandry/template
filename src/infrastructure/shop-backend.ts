import type { ShopBackend } from "@/application/ports/shop-backend";
import { createDemoBackend } from "./demo/demo-backend";
import { createSupabaseBackend } from "./supabase/supabase-backend";
import { supabaseConfigured } from "./supabase/supabase-client";

export function createShopBackend(): ShopBackend {
  return supabaseConfigured() ? createSupabaseBackend() : createDemoBackend();
}
