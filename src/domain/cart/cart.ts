export type CartLine = { productId: string; variantId?: string | null; qty: number };

export const MAX_LINE_QTY = 20;

export function lineKey(line: Pick<CartLine, "productId" | "variantId">): string {
  return `${line.productId}:${line.variantId ?? ""}`;
}

export function sameLine(
  a: Pick<CartLine, "productId" | "variantId">,
  b: Pick<CartLine, "productId" | "variantId">,
): boolean {
  return lineKey(a) === lineKey(b);
}

/** Suma una línea a la cesta; la misma pieza y variante se junta en una sola línea. */
export function addLine(cart: CartLine[], line: CartLine, max = MAX_LINE_QTY): CartLine[] {
  const current = cart.find((entry) => sameLine(entry, line));
  const qty = Math.min(max, (current?.qty ?? 0) + line.qty);
  const next: CartLine = { productId: line.productId, variantId: line.variantId ?? null, qty };
  return current ? cart.map((entry) => (sameLine(entry, line) ? next : entry)) : [...cart, next];
}

export function setLineQty(
  cart: CartLine[],
  ref: Pick<CartLine, "productId" | "variantId">,
  qty: number,
  max = MAX_LINE_QTY,
): CartLine[] {
  if (qty <= 0) return cart.filter((entry) => !sameLine(entry, ref));
  return cart.map((entry) => (sameLine(entry, ref) ? { ...entry, qty: Math.min(max, qty) } : entry));
}
