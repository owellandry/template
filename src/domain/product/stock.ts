import type { Product, ProductVariant } from "./product";

/** «M · Azul», «M» o «Azul», según lo que tenga la variante. */
export function variantLabel(variant: Pick<ProductVariant, "size" | "color">): string {
  return [variant.size, variant.color].filter(Boolean).join(" · ");
}

export function findVariant(
  product: Product,
  variantId: string | null | undefined,
): ProductVariant | null {
  if (!variantId) return null;
  return product.variants.find((variant) => variant.id === variantId) ?? null;
}

/** Unidades que quedan de una pieza o variante. `null` = sin límite. */
export function unitStock(product: Product, variant: ProductVariant | null): number | null {
  return variant ? variant.stock : product.stock;
}

/** Tamaño máximo que se puede pedir de una línea (nunca más de 20). */
export function maxQty(product: Product, variant: ProductVariant | null): number {
  const stock = unitStock(product, variant);
  return stock === null ? 20 : Math.max(0, Math.min(20, stock));
}

export function isSoldOut(product: Product): boolean {
  if (product.supplierStock === "agotado") return true;
  if (product.variants.length > 0) {
    return product.variants.every((variant) => variant.stock !== null && variant.stock <= 0);
  }
  return product.stock !== null && product.stock <= 0;
}

export function isLowStock(product: Product): boolean {
  if (isSoldOut(product)) return false;
  if (product.supplierStock === "bajo") return true;
  const stocks =
    product.variants.length > 0 ? product.variants.map((variant) => variant.stock) : [product.stock];
  return stocks.some((stock) => stock !== null && stock > 0 && stock <= 3);
}

/**
 * Comprueba una línea contra el stock. Devuelve el mensaje para el cliente,
 * o `null` si se puede vender. El servidor repite esta comprobación.
 */
export function stockProblem(
  product: Product,
  variantId: string | null | undefined,
  qty: number,
): string | null {
  if (product.supplierStock === "agotado") {
    return `Ahora mismo no hay «${product.name}» en el taller.`;
  }
  const variant = findVariant(product, variantId);
  if (product.variants.length > 0 && !variant) {
    return variantId
      ? `Esa opción de «${product.name}» ya no está. Elige otra.`
      : `Elige talla y color de «${product.name}».`;
  }
  const available = unitStock(product, variant);
  if (available === null) return null;
  const name = variant ? `${product.name} (${variantLabel(variant)})` : product.name;
  if (available <= 0) return `«${name}» se ha agotado.`;
  if (qty > available) {
    return available === 1 ? `Solo queda 1 de «${name}».` : `Solo quedan ${available} de «${name}».`;
  }
  return null;
}

export function priceRange(product: Product): { min: number; max: number } {
  if (product.variants.length === 0) return { min: product.priceCents, max: product.priceCents };
  const prices = product.variants.map((variant) => variant.priceCents);
  return { min: Math.min(...prices), max: Math.max(...prices) };
}

export type StockMove = { productId: string; variantId: string | null; qty: number };

/**
 * Descuenta (`-1`) o devuelve (`+1`) stock sobre una copia editable del catálogo.
 * Lo que no tiene control de stock (`null`) no se toca. Si no alcanza, lanza el
 * mismo mensaje que ve el cliente y no deja nada a medias.
 */
export function adjustStock(products: Product[], moves: StockMove[], sign: 1 | -1): void {
  const planned = new Map<{ stock: number | null }, number>();
  for (const move of moves) {
    const product = products.find((entry) => entry.id === move.productId);
    if (!product) continue;
    const variant = findVariant(product, move.variantId);
    const target: { stock: number | null } = variant ?? product;
    if (target.stock === null) continue;
    const base = planned.get(target) ?? target.stock;
    const next = base + sign * move.qty;
    if (next < 0) {
      const name = variant ? `${product.name} (${variantLabel(variant)})` : product.name;
      if (base <= 0) throw new Error(`«${name}» se ha agotado.`);
      throw new Error(base === 1 ? `Solo queda 1 de «${name}».` : `Solo quedan ${base} de «${name}».`);
    }
    planned.set(target, next);
  }
  for (const [target, value] of planned) target.stock = value;
}
