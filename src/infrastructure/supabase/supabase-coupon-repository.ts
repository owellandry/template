import type { CouponRepository } from "@/application/ports/coupon-repository";
import { normalizeCoupon, type PublicCoupon } from "@/domain/coupon/coupon";
import { supabase } from "./supabase-client";
import { raise } from "./supabase-errors";
import { toCoupon, toCouponRow, type CouponRow } from "./supabase-rows";

type CheckRow = { code: string; kind: PublicCoupon["kind"]; value: number; min_subtotal_cents: number };

export function createSupabaseCouponRepository(): CouponRepository {
  async function all() {
    const { data, error } = await supabase().from("coupons").select("*").order("created_at", { ascending: false });
    raise(error);
    return ((data ?? []) as CouponRow[]).map(toCoupon);
  }
  return {
    list: all,
    async save(input) {
      const existing = await all();
      const normalized = normalizeCoupon(input, existing);
      const previous = existing.find((coupon) => coupon.id === normalized.id);
      const row = toCouponRow({
        ...normalized,
        id: normalized.id || crypto.randomUUID(),
        usedCount: previous?.usedCount ?? 0,
        createdAt: previous?.createdAt ?? new Date().toISOString(),
      });
      const { error } = await supabase().from("coupons").upsert(row);
      raise(error);
    },
    async remove(id) {
      const { error } = await supabase().from("coupons").delete().eq("id", id);
      raise(error);
    },
    async check(code, subtotalCents) {
      const { data, error } = await supabase().rpc("check_coupon", {
        p_code: code,
        p_subtotal: subtotalCents,
      });
      raise(error);
      const row = data as CheckRow;
      return { code: row.code, kind: row.kind, value: row.value, minSubtotalCents: row.min_subtotal_cents };
    },
  };
}
