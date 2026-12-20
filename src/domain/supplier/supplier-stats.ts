import type { Order, OrderEvent } from "@/domain/order/order";

export type SupplierStats = {
  orderCount: number;
  /** Venta de las piezas de este taller (sin envío ni descuento). */
  salesCents: number;
  /** Lo que se le paga al taller. */
  costCents: number;
  /** Días medios entre mandarle el pedido y que salga (en tránsito); null si no hay datos. */
  avgLeadDays: number | null;
  /** Pedidos con plazo medido. */
  measured: number;
};

const DAY_MS = 86_400_000;

/** Primera vez que el pedido pasó a «en tránsito». */
function shippedAt(orderId: string, events: OrderEvent[]): string | null {
  const found = events
    .filter((event) => event.orderId === orderId && event.toStatus === "en_transito")
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt))[0];
  return found?.createdAt ?? null;
}

export function ordersOfSupplier(orders: Order[], supplierId: string): Order[] {
  return orders
    .filter((order) => order.items.some((item) => item.supplierId === supplierId))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export function supplierStats(orders: Order[], events: OrderEvent[], supplierId: string): SupplierStats {
  const own = ordersOfSupplier(orders, supplierId).filter((order) => order.status !== "cancelado");
  let salesCents = 0;
  let costCents = 0;
  const leads: number[] = [];
  for (const order of own) {
    for (const item of order.items) {
      if (item.supplierId !== supplierId) continue;
      salesCents += item.unitPriceCents * item.qty;
      costCents += item.unitCostCents * item.qty;
    }
    const shipped = shippedAt(order.id, events);
    if (order.supplierSentAt && shipped) {
      const days = (new Date(shipped).getTime() - new Date(order.supplierSentAt).getTime()) / DAY_MS;
      if (days >= 0) leads.push(days);
    }
  }
  const avg = leads.length ? leads.reduce((sum, days) => sum + days, 0) / leads.length : null;
  return {
    orderCount: own.length,
    salesCents,
    costCents,
    avgLeadDays: avg === null ? null : Math.round(avg * 10) / 10,
    measured: leads.length,
  };
}
