import type { SupplierRepository } from "@/application/ports/supplier-repository";
import { normalizeSupplier } from "@/domain/supplier/supplier-rules";
import { supabase } from "./supabase-client";
import { raise } from "./supabase-errors";
import { toSupplier, type SupplierRow } from "./supabase-rows";

export function createSupabaseSupplierRepository(): SupplierRepository {
  return {
    async list() {
      const { data, error } = await supabase().from("suppliers").select("*").order("name");
      raise(error);
      return ((data ?? []) as SupplierRow[]).map(toSupplier);
    },
    async save(input) {
      const normalized = normalizeSupplier(input);
      const id = normalized.id || crypto.randomUUID();
      const existing = await supabase().from("suppliers").select("created_at").eq("id", id).maybeSingle();
      raise(existing.error);
      const createdAt =
        (existing.data as { created_at: string } | null)?.created_at ?? new Date().toISOString();
      const { error } = await supabase()
        .from("suppliers")
        .upsert({
          id,
          name: normalized.name,
          contact_email: normalized.contactEmail,
          country: normalized.country,
          lead_days: normalized.leadDays,
          notes: normalized.notes,
          active: normalized.active,
          created_at: createdAt,
        });
      raise(error);
      if (!normalized.active) {
        const hidden = await supabase().from("products").update({ active: false }).eq("supplier_id", id);
        raise(hidden.error);
      }
    },
    async remove(id) {
      const { error } = await supabase().from("suppliers").delete().eq("id", id);
      raise(error);
    },
  };
}
