import type { Coupon, CouponInput, PublicCoupon } from "@/domain/coupon/coupon";

export type CouponRepository = {
  list: () => Promise<Coupon[]>;
  save: (input: CouponInput) => Promise<void>;
  remove: (id: string) => Promise<void>;
  /** Comprueba un código con el subtotal de la cesta. Lanza con el motivo si no vale. */
  check: (code: string, subtotalCents: number) => Promise<PublicCoupon>;
};
