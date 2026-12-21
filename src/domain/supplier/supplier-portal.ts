import type { Order } from "@/domain/order/order";
import type { StockTarget } from "./stock-feed";

export type PortalUpdate = {
  kind: StockTarget["kind"];
  id: string;
  stock: number;
  costCents: number;
  leadDays: number;
};

/** Valida lo que el proveedor puede cambiar (nunca precios de venta). Lanza el motivo. */
export function validatePortalUpdate(update: PortalUpdate): PortalUpdate {
  if (update.kind !== "product" && update.kind !== "variant") throw new Error("Tipo no válido.");
  if (!Number.isInteger(update.stock) || update.stock < 0 || update.stock > 100_000) {
    throw new Error("El stock tiene que ser un entero entre 0 y 100000.");
  }
  if (!Number.isInteger(update.costCents) || update.costCents < 0 || update.costCents > 10_000_000) {
    throw new Error("El coste no es válido.");
  }
  if (!Number.isInteger(update.leadDays) || update.leadDays < 1 || update.leadDays > 90) {
    throw new Error("El plazo tiene que estar entre 1 y 90 días.");
  }
  return update;
}

export const PORTAL_ORDER_STATUSES = ["pagado", "al_proveedor", "en_transito", "entregado", "devolucion"] as const;

export type PortalOrderItem = { id: string; name: string; variantLabel: string; sku: string; qty: number };

/** Lo que ve el proveedor de un pedido: destinatario y sus líneas, sin importes ni datos de contacto. */
export type PortalOrder = {
  id: string;
  number: string;
  status: Order["status"];
  createdAt: string;
  customerName: string;
  addressLine: string;
  city: string;
  postalCode: string;
  country: string;
  notes: string;
  items: PortalOrderItem[];
};

/** Pedidos con piezas del proveedor, ya pagados, recortados a sus propias líneas. */
export function portalOrdersFor(orders: Order[], supplierId: string): PortalOrder[] {
  const out: PortalOrder[] = [];
  for (const order of orders) {
    if (!(PORTAL_ORDER_STATUSES as readonly string[]).includes(order.status)) continue;
    const items = order.items.filter((item) => item.supplierId === supplierId);
    if (items.length === 0) continue;
    out.push({
      id: order.id,
      number: order.number,
      status: order.status,
      createdAt: order.createdAt,
      customerName: order.customerName,
      addressLine: order.addressLine,
      city: order.city,
      postalCode: order.postalCode,
      country: order.country,
      notes: order.notes,
      items: items.map((item) => ({
        id: item.id,
        name: item.name,
        variantLabel: item.variantLabel,
        sku: item.supplierSku,
        qty: item.qty,
      })),
    });
  }
  return out.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

/** Piezas y variantes de un proveedor como destinos de stock (las piezas con variantes solo aportan variantes). */
export function stockTargetsOf(
  products: {
    id: string;
    name: string;
    supplierId: string;
    supplierSku: string;
    stock: number | null;
    costCents: number;
    leadDays: number;
    archived?: boolean;
    variants: { id: string; size: string; color: string; supplierSku: string; stock: number | null; costCents: number }[];
  }[],
  supplierId: string,
): StockTarget[] {
  const targets: StockTarget[] = [];
  for (const product of products) {
    if (product.supplierId !== supplierId || product.archived) continue;
    if (product.variants.length === 0) {
      targets.push({
        kind: "product",
        id: product.id,
        productId: product.id,
        productName: product.name,
        label: "",
        sku: product.supplierSku,
        stock: product.stock,
        costCents: product.costCents,
        leadDays: product.leadDays,
      });
      continue;
    }
    for (const variant of product.variants) {
      targets.push({
        kind: "variant",
        id: variant.id,
        productId: product.id,
        productName: product.name,
        label: [variant.size, variant.color].filter(Boolean).join(" · "),
        sku: variant.supplierSku,
        stock: variant.stock,
        costCents: variant.costCents,
        leadDays: product.leadDays,
      });
    }
  }
  return targets;
}
