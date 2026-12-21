import type { SupplierOps, SupplierPortalGateway } from "@/application/ports/supplier-portal";
import { createDemoStore, openStorage } from "@/infrastructure/demo/demo-store";
import { supabaseConfigured } from "@/infrastructure/supabase/supabase-config";

/** Portal del proveedor: Supabase si hay conexión; si no, la simulación de la demo. Carga bajo demanda. */
export async function createSupplierPortal(): Promise<SupplierPortalGateway> {
  if (supabaseConfigured()) {
    const { createSupabaseSupplierPortal } = await import("./supabase-supplier-portal");
    return createSupabaseSupplierPortal();
  }
  const { createDemoSupplierPortal } = await import("./demo-supplier-portal");
  return createDemoSupplierPortal(createDemoStore(), openStorage());
}

export async function createSupplierOps(): Promise<SupplierOps> {
  if (supabaseConfigured()) {
    const { createSupabaseSupplierOps } = await import("./supabase-supplier-portal");
    return createSupabaseSupplierOps();
  }
  const { createDemoSupplierOps } = await import("./demo-supplier-portal");
  return createDemoSupplierOps(createDemoStore(), openStorage());
}
