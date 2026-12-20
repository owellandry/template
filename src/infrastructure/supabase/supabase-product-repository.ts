import type { ProductRepository } from "@/application/ports/product-repository";
import { normalizeProduct } from "@/domain/product/product-rules";
import { supabase } from "./supabase-client";
import { raise } from "./supabase-errors";
import {
  toProduct,
  toProductRow,
  toSupplier,
  toVariantRow,
  type ProductRow,
  type SupplierRow,
} from "./supabase-rows";

export function createSupabaseProductRepository(): ProductRepository {
  return {
    async list() {
      const { data, error } = await supabase()
        .from("products")
        .select("*, product_variants(*)")
        .order("created_at", { ascending: false });
      raise(error);
      return ((data ?? []) as ProductRow[]).map(toProduct);
    },
    async save(input) {
      const [productsResult, suppliersResult] = await Promise.all([
        supabase().from("products").select("*, product_variants(*)"),
        supabase().from("suppliers").select("*"),
      ]);
      raise(productsResult.error);
      raise(suppliersResult.error);
      const products = ((productsResult.data ?? []) as ProductRow[]).map(toProduct);
      const suppliers = ((suppliersResult.data ?? []) as SupplierRow[]).map(toSupplier);
      const normalized = normalizeProduct(input, products, suppliers);
      const id = normalized.id || crypto.randomUUID();
      const previous = products.find((product) => product.id === id);
      const variants = normalized.variants.map((variant) => ({
        ...variant,
        id: variant.id || crypto.randomUUID(),
      }));
      const row = toProductRow({
        ...normalized,
        id,
        variants,
        createdAt: previous?.createdAt ?? new Date().toISOString(),
      });
      const { error } = await supabase().from("products").upsert(row);
      raise(error);

      // Las variantes que ya no están se borran (en los pedidos queda su texto).
      const keep = variants.map((variant) => variant.id);
      const stale = (previous?.variants ?? []).map((variant) => variant.id).filter((old) => !keep.includes(old));
      if (stale.length > 0) {
        const removed = await supabase().from("product_variants").delete().in("id", stale);
        raise(removed.error);
      }
      if (variants.length > 0) {
        const saved = await supabase()
          .from("product_variants")
          .upsert(variants.map((variant, index) => toVariantRow({ ...variant }, id, index)));
        raise(saved.error);
      }
    },
    async remove(id) {
      const { error } = await supabase().from("products").delete().eq("id", id);
      raise(error);
    },
  };
}
