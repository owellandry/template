export type CouponKind = "percent" | "fixed";

export type Coupon = {
  id: string;
  code: string;
  kind: CouponKind;
  /** Porcentaje (1 a 100) o importe fijo en céntimos. */
  value: number;
  minSubtotalCents: number;
  expiresAt: string | null;
  maxUses: number | null;
  usedCount: number;
  active: boolean;
  createdAt: string;
};

export type CouponInput = Omit<Coupon, "id" | "createdAt" | "usedCount"> & { id?: string };

/** Lo que la tienda necesita para calcular el descuento. */
export type PublicCoupon = Pick<Coupon, "code" | "kind" | "value" | "minSubtotalCents">;

export type CouponRule = PublicCoupon & Partial<Pick<Coupon, "expiresAt" | "maxUses" | "usedCount" | "active">>;

export function normalizeCode(code: string): string {
  return code.trim().toUpperCase().replace(/\s+/g, "");
}

export function normalizeCoupon(
  input: CouponInput,
  existing: Pick<Coupon, "id" | "code">[],
): Omit<Coupon, "usedCount" | "createdAt"> {
  const code = normalizeCode(input.code);
  if (!/^[A-Z0-9_-]{3,24}$/.test(code)) {
    throw new Error("El código lleva de 3 a 24 letras, números o guiones.");
  }
  if (existing.some((entry) => entry.code === code && entry.id !== input.id)) {
    throw new Error("Ya hay un cupón con ese código.");
  }
  if (input.kind !== "percent" && input.kind !== "fixed") throw new Error("Elige el tipo de descuento.");
  if (input.kind === "percent") {
    if (!Number.isInteger(input.value) || input.value < 1 || input.value > 100) {
      throw new Error("El porcentaje tiene que estar entre 1 y 100.");
    }
  } else if (!Number.isInteger(input.value) || input.value < 1 || input.value > 10_000_000) {
    throw new Error("El importe del descuento tiene que ser mayor que cero.");
  }
  if (!Number.isInteger(input.minSubtotalCents) || input.minSubtotalCents < 0 || input.minSubtotalCents > 10_000_000) {
    throw new Error("La compra mínima no es válida.");
  }
  if (input.expiresAt !== null && Number.isNaN(Date.parse(input.expiresAt))) {
    throw new Error("La fecha de caducidad no es válida.");
  }
  if (input.maxUses !== null && (!Number.isInteger(input.maxUses) || input.maxUses < 1 || input.maxUses > 1_000_000)) {
    throw new Error("Los usos máximos tienen que ser un número entero mayor que cero.");
  }
  return {
    id: input.id ?? "",
    code,
    kind: input.kind,
    value: input.value,
    minSubtotalCents: input.minSubtotalCents,
    expiresAt: input.expiresAt,
    maxUses: input.maxUses,
    active: input.active,
  };
}

/** Por qué no se puede usar el cupón con esta compra, o `null` si vale. */
export function couponProblem(coupon: CouponRule, subtotalCents: number, now: Date): string | null {
  if (coupon.active === false) return "Ese cupón no está activo.";
  if (coupon.expiresAt && Date.parse(coupon.expiresAt) < now.getTime()) return "Ese cupón ha caducado.";
  if (coupon.maxUses != null && (coupon.usedCount ?? 0) >= coupon.maxUses) {
    return "Ese cupón ya se ha usado todas las veces posibles.";
  }
  if (subtotalCents < coupon.minSubtotalCents) {
    return `Ese cupón vale a partir de ${(coupon.minSubtotalCents / 100).toFixed(2).replace(".", ",")} € de compra.`;
  }
  return null;
}

export function couponDiscountCents(coupon: PublicCoupon, subtotalCents: number): number {
  const raw = coupon.kind === "percent" ? Math.floor((subtotalCents * coupon.value) / 100) : coupon.value;
  return Math.max(0, Math.min(subtotalCents, raw));
}

export function couponSummary(coupon: PublicCoupon): string {
  return coupon.kind === "percent"
    ? `${coupon.value} % de descuento`
    : `${(coupon.value / 100).toFixed(2).replace(".", ",")} € de descuento`;
}
