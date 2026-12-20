import type { Product } from "@/domain/product/product";
import { shop, type ShippingSettings } from "@/domain/shared/shop";

// El envío sale de la configuración de la tienda (`shop`), que se rellena en /setup.
// En Supabase, `place_order` lee los mismos valores de la tabla `shop_settings`.

export type QuoteLine = {
  product: Product;
  qty: number;
  lineTotalCents: number;
  lineCostCents: number;
};

export type Quote = {
  lines: QuoteLine[];
  subtotalCents: number;
  costCents: number;
  shippingCents: number;
  totalCents: number;
};

export function shippingCentsFor(
  subtotalCents: number,
  settings: Pick<ShippingSettings, "shippingCents" | "freeShippingFromCents"> = shop,
): number {
  if (subtotalCents <= 0) return 0;
  return subtotalCents >= settings.freeShippingFromCents ? 0 : settings.shippingCents;
}

export function quote(
  catalog: Product[],
  items: { productId: string; qty: number }[],
  settings: Pick<ShippingSettings, "shippingCents" | "freeShippingFromCents"> = shop,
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
    if (product.supplierStock === "agotado") {
      throw new Error(`Ahora mismo no hay «${product.name}» en el taller.`);
    }
    lines.push({
      product,
      qty: item.qty,
      lineTotalCents: product.priceCents * item.qty,
      lineCostCents: product.costCents * item.qty,
    });
  }

  const subtotalCents = lines.reduce((sum, line) => sum + line.lineTotalCents, 0);
  const costCents = lines.reduce((sum, line) => sum + line.lineCostCents, 0);
  const shippingCents = shippingCentsFor(subtotalCents, settings);
  return {
    lines,
    subtotalCents,
    costCents,
    shippingCents,
    totalCents: subtotalCents + shippingCents,
  };
}

export function marginCents(priceCents: number, costCents: number): number {
  return priceCents - costCents;
}

export function marginPercent(priceCents: number, costCents: number): number {
  if (priceCents <= 0) return 0;
  return Math.round(((priceCents - costCents) / priceCents) * 100);
}
