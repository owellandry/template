import type { ProductRepository } from "@/application/ports/product-repository";
import { normalizeProduct } from "@/domain/product/product-rules";
import { supabase } from "./supabase-client";
import { raise } from "./supabase-errors";
import { toProduct, toProductRow, toSupplier, type ProductRow, type SupplierRow } from "./supabase-rows";

export function createSupabaseProductRepository(): ProductRepository {
  return {
    async list() {
      const { data, error } = await supabase()
        .from("products")
        .select("*")
        .order("created_at", { ascending: false });
      raise(error);
      return ((data ?? []) as ProductRow[]).map(toProduct);
    },
    async save(input) {
      const [productsResult, suppliersResult] = await Promise.all([
        supabase().from("products").select("*"),
        supabase().from("suppliers").select("*"),
      ]);
      raise(productsResult.error);
      raise(suppliersResult.error);
      const products = ((productsResult.data ?? []) as ProductRow[]).map(toProduct);
      const suppliers = ((suppliersResult.data ?? []) as SupplierRow[]).map(toSupplier);
      const normalized = normalizeProduct(input, products, suppliers);
      const id = normalized.id || crypto.randomUUID();
      const previous = products.find((product) => product.id === id);
      const row = toProductRow({
        ...normalized,
        id,
        createdAt: previous?.createdAt ?? new Date().toISOString(),
      });
      const { error } = await supabase().from("products").upsert(row);
      raise(error);
    },
    async remove(id) {
      const { error } = await supabase().from("products").delete().eq("id", id);
      raise(error);
    },
  };
}
