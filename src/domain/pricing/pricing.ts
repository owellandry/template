import type { Product, ProductVariant } from "@/domain/product/product";
import { findVariant, stockProblem } from "@/domain/product/stock";
import { couponDiscountCents, couponProblem, type CouponRule, type PublicCoupon } from "@/domain/coupon/coupon";
import {
  NO_SERVICE_MESSAGE,
  defaultShippingConfig,
  pickupRate,
  resolveRate,
  shippingForRate,
  type Destination,
  type ResolvedRate,
  type ShippingConfig,
} from "@/domain/shipping/shipping";
import { shop, type ShippingSettings } from "@/domain/shared/shop";

// El envío sale de la configuración de la tienda (`shop`), que se rellena en /setup,
// y de las tarifas por zona (`ShippingConfig`). En Supabase, `place_order` lee los
// mismos valores de la tabla `shop_settings`.

type BaseShipping = Pick<ShippingSettings, "shippingCents" | "freeShippingFromCents">;

export type QuoteLine = {
  product: Product;
  variant: ProductVariant | null;
  qty: number;
  unitPriceCents: number;
  unitCostCents: number;
  lineTotalCents: number;
  lineCostCents: number;
};

export type Quote = {
  lines: QuoteLine[];
  subtotalCents: number;
  discountCents: number;
  coupon: PublicCoupon | null;
  costCents: number;
  shippingCents: number;
  shippingLabel: string;
  shippingZone: ResolvedRate["zone"];
  totalCents: number;
};

export type QuoteOptions = {
  shipping?: ShippingConfig;
  /** Sin destino se calcula con la tarifa de la península. */
  destination?: Destination | null;
  pickup?: boolean;
  coupon?: CouponRule | null;
  now?: Date;
  /** Si es `false`, no se comprueba el stock (solo para estimaciones). */
  checkStock?: boolean;
};

export type QuoteItem = { productId: string; variantId?: string | null; qty: number };

export function shippingCentsFor(subtotalCents: number, settings: BaseShipping = shop): number {
  if (subtotalCents <= 0) return 0;
  return subtotalCents >= settings.freeShippingFromCents ? 0 : settings.shippingCents;
}

export function lineKeyOf(item: Pick<QuoteItem, "productId" | "variantId">): string {
  return `${item.productId}:${item.variantId ?? ""}`;
}

/** Problemas de stock por línea (clave `producto:variante`), para marcarlos uno a uno en la cesta. */
export function lineProblems(catalog: Product[], items: QuoteItem[]): Map<string, string> {
  const problems = new Map<string, string>();
  for (const item of items) {
    const product = catalog.find((entry) => entry.id === item.productId);
    if (!product || !product.active) {
      problems.set(lineKeyOf(item), "Esta pieza ya no está a la venta.");
      continue;
    }
    const problem = stockProblem(product, item.variantId, item.qty);
    if (problem) problems.set(lineKeyOf(item), problem);
  }
  return problems;
}

export function quote(
  catalog: Product[],
  items: QuoteItem[],
  settings: BaseShipping = shop,
  options: QuoteOptions = {},
): Quote {
  if (items.length === 0) throw new Error("La cesta está vacía.");
  if (items.length > 30) throw new Error("Hay demasiadas líneas en la cesta.");

  const lines: QuoteLine[] = [];
  for (const item of items) {
    if (!Number.isInteger(item.qty) || item.qty < 1 || item.qty > 20) {
      throw new Error("La cantidad tiene que estar entre 1 y 20.");
    }
    const product = catalog.find((entry) => entry.id === item.productId);
    if (!product || !product.active) {
      throw new Error("Hay una pieza que ya no está a la venta.");
    }
    if (options.checkStock !== false) {
      const problem = stockProblem(product, item.variantId, item.qty);
      if (problem) throw new Error(problem);
    } else if (product.supplierStock === "agotado") {
      throw new Error(`Ahora mismo no hay «${product.name}» en el taller.`);
    }
    const variant = findVariant(product, item.variantId);
    const unitPriceCents = variant ? variant.priceCents : product.priceCents;
    const unitCostCents = variant ? variant.costCents : product.costCents;
    lines.push({
      product,
      variant,
      qty: item.qty,
      unitPriceCents,
      unitCostCents,
      lineTotalCents: unitPriceCents * item.qty,
      lineCostCents: unitCostCents * item.qty,
    });
  }

  // Dos líneas de la misma pieza y variante se suman para el stock.
  if (options.checkStock !== false) {
    const totals = new Map<string, number>();
    for (const line of lines) {
      const key = lineKeyOf({ productId: line.product.id, variantId: line.variant?.id });
      const total = (totals.get(key) ?? 0) + line.qty;
      totals.set(key, total);
      const problem = stockProblem(line.product, line.variant?.id, total);
      if (problem) throw new Error(problem);
    }
  }

  const subtotalCents = lines.reduce((sum, line) => sum + line.lineTotalCents, 0);
  const costCents = lines.reduce((sum, line) => sum + line.lineCostCents, 0);

  let discountCents = 0;
  let coupon: PublicCoupon | null = null;
  if (options.coupon) {
    const problem = couponProblem(options.coupon, subtotalCents, options.now ?? new Date());
    if (problem) throw new Error(problem);
    coupon = {
      code: options.coupon.code,
      kind: options.coupon.kind,
      value: options.coupon.value,
      minSubtotalCents: options.coupon.minSubtotalCents,
    };
    discountCents = couponDiscountCents(coupon, subtotalCents);
  }

  const discounted = subtotalCents - discountCents;
  const config = options.shipping ?? defaultShippingConfig(settings);
  let rate: ResolvedRate | null;
  if (options.pickup) {
    rate = pickupRate(config);
    if (!rate) throw new Error("La recogida en tienda no está disponible.");
  } else {
    rate = resolveRate(config, options.destination ?? { country: "España", postalCode: "" });
    if (!rate) throw new Error(NO_SERVICE_MESSAGE);
  }
  const shippingCents = shippingForRate(rate, discounted);
  return {
    lines,
    subtotalCents,
    discountCents,
    coupon,
    costCents,
    shippingCents,
    shippingLabel: rate.label,
    shippingZone: rate.zone,
    totalCents: discounted + shippingCents,
  };
}

export function marginCents(priceCents: number, costCents: number): number {
  return priceCents - costCents;
}

export function marginPercent(priceCents: number, costCents: number): number {
  if (priceCents <= 0) return 0;
  return Math.round(((priceCents - costCents) / priceCents) * 100);
}
