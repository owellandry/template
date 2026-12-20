import type { CouponRepository } from "@/application/ports/coupon-repository";
import { couponProblem, normalizeCode, normalizeCoupon, type PublicCoupon } from "@/domain/coupon/coupon";
import type { DemoStore } from "./demo-store";

export function createDemoCouponRepository(store: DemoStore): CouponRepository {
  return {
    async list() {
      return [...store.read().coupons].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    },
    async save(input) {
      const db = store.read();
      const normalized = normalizeCoupon(input, db.coupons);
      if (normalized.id) {
        const index = db.coupons.findIndex((coupon) => coupon.id === normalized.id);
        if (index < 0) throw new Error("Ese cupón ya no está.");
        db.coupons[index] = { ...db.coupons[index], ...normalized };
      } else {
        db.coupons.unshift({
          ...normalized,
          id: crypto.randomUUID(),
          usedCount: 0,
          createdAt: new Date().toISOString(),
        });
      }
      store.write(db);
    },
    async remove(id) {
      const db = store.read();
      db.coupons = db.coupons.filter((coupon) => coupon.id !== id);
      store.write(db);
    },
    async check(code, subtotalCents): Promise<PublicCoupon> {
      const wanted = normalizeCode(code);
      const coupon = store.read().coupons.find((entry) => entry.code === wanted);
      if (!coupon) throw new Error("Ese cupón no existe.");
      const problem = couponProblem(coupon, subtotalCents, new Date());
      if (problem) throw new Error(problem);
      return {
        code: coupon.code,
        kind: coupon.kind,
        value: coupon.value,
        minSubtotalCents: coupon.minSubtotalCents,
      };
    },
  };
}
