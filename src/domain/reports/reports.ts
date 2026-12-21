import type { Order } from "@/domain/order/order";
import type { Supplier } from "@/domain/supplier/supplier";

/**
 * Agregaciones del panel. Funciones puras sobre pedidos: sin fechas "de hoy" ni E/S.
 * Cuentan los pedidos vivos (ni cancelados ni reembolsados). Ingresos = total cobrado
 * (con envío); margen = subtotal - descuento - coste de las piezas, igual que el resumen.
 */

export type DateRange = { from: string | null; to: string | null };

const DEAD = new Set(["cancelado", "reembolsado"]);

export function isLive(order: Pick<Order, "status">): boolean {
  return !DEAD.has(order.status);
}

/** Pedidos vivos dentro del rango (fechas `YYYY-MM-DD`, ambas incluidas, en UTC). */
export function ordersInRange(orders: Order[], range: DateRange): Order[] {
  const from = range.from ? `${range.from}T00:00:00.000Z` : null;
  const to = range.to ? `${range.to}T23:59:59.999Z` : null;
  return orders.filter((order) => {
    if (!isLive(order)) return false;
    if (from && order.createdAt < from) return false;
    if (to && order.createdAt > to) return false;
    return true;
  });
}

export function orderMarginCents(order: Pick<Order, "subtotalCents" | "discountCents" | "costCents">): number {
  return order.subtotalCents - order.discountCents - order.costCents;
}

export type MonthRow = {
  /** `YYYY-MM`. */
  month: string;
  orders: number;
  revenueCents: number;
  marginCents: number;
  avgTicketCents: number;
};

export type Totals = Omit<MonthRow, "month">;

export function totals(orders: Order[]): Totals {
  const revenueCents = orders.reduce((sum, order) => sum + order.totalCents, 0);
  const marginCents = orders.reduce((sum, order) => sum + orderMarginCents(order), 0);
  return {
    orders: orders.length,
    revenueCents,
    marginCents,
    avgTicketCents: orders.length === 0 ? 0 : Math.round(revenueCents / orders.length),
  };
}

export function monthKey(iso: string): string {
  return iso.slice(0, 7);
}

/** Una fila por mes con pedidos, de más antiguo a más reciente. Los meses vacíos del medio se rellenan con ceros. */
export function monthlyReport(orders: Order[], range: DateRange = { from: null, to: null }): MonthRow[] {
  const live = ordersInRange(orders, range);
  const byMonth = new Map<string, Order[]>();
  for (const order of live) {
    const key = monthKey(order.createdAt);
    const list = byMonth.get(key);
    if (list) list.push(order);
    else byMonth.set(key, [order]);
  }
  const keys = [...byMonth.keys()].sort();
  const first = keys[0];
  const last = keys[keys.length - 1];
  if (!first || !last) return [];
  const rows: MonthRow[] = [];
  let [year, month] = first.split("-").map(Number) as [number, number];
  for (let guard = 0; guard < 600; guard += 1) {
    const key = `${year}-${String(month).padStart(2, "0")}`;
    rows.push({ month: key, ...totals(byMonth.get(key) ?? []) });
    if (key === last) break;
    month += 1;
    if (month > 12) {
      month = 1;
      year += 1;
    }
  }
  return rows;
}

export type ProductRow = {
  productId: string;
  name: string;
  units: number;
  revenueCents: number;
  marginCents: number;
};

function productRows(orders: Order[]): ProductRow[] {
  const rows = new Map<string, ProductRow>();
  for (const order of orders) {
    for (const item of order.items) {
      const row = rows.get(item.productId) ?? {
        productId: item.productId,
        name: item.name,
        units: 0,
        revenueCents: 0,
        marginCents: 0,
      };
      row.units += item.qty;
      row.revenueCents += item.qty * item.unitPriceCents;
      row.marginCents += item.qty * (item.unitPriceCents - item.unitCostCents);
      rows.set(item.productId, row);
    }
  }
  return [...rows.values()];
}

export type TopBy = "units" | "margin";

/** Piezas más vendidas por unidades o por margen. Desempata por nombre para que el orden sea estable. */
export function topProducts(orders: Order[], by: TopBy, limit = 5, range: DateRange = { from: null, to: null }): ProductRow[] {
  const key = by === "units" ? "units" : "marginCents";
  return productRows(ordersInRange(orders, range))
    .sort((a, b) => b[key] - a[key] || a.name.localeCompare(b.name, "es"))
    .slice(0, Math.max(0, limit));
}

export type SupplierRow = {
  supplierId: string;
  name: string;
  units: number;
  revenueCents: number;
  costCents: number;
  marginCents: number;
};

export function salesBySupplier(
  orders: Order[],
  suppliers: Pick<Supplier, "id" | "name">[],
  range: DateRange = { from: null, to: null },
): SupplierRow[] {
  const rows = new Map<string, SupplierRow>();
  for (const order of ordersInRange(orders, range)) {
    for (const item of order.items) {
      const row = rows.get(item.supplierId) ?? {
        supplierId: item.supplierId,
        name: suppliers.find((entry) => entry.id === item.supplierId)?.name ?? "Proveedor desconocido",
        units: 0,
        revenueCents: 0,
        costCents: 0,
        marginCents: 0,
      };
      row.units += item.qty;
      row.revenueCents += item.qty * item.unitPriceCents;
      row.costCents += item.qty * item.unitCostCents;
      row.marginCents = row.revenueCents - row.costCents;
      rows.set(item.supplierId, row);
    }
  }
  return [...rows.values()].sort((a, b) => b.revenueCents - a.revenueCents || a.name.localeCompare(b.name, "es"));
}

const MONTHS = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];

/** `2026-12` → `dic 2026`. */
export function monthLabel(key: string): string {
  const [year, month] = key.split("-");
  const name = MONTHS[Number(month) - 1];
  return name ? `${name} ${year}` : key;
}

/** Valida un rango escrito por el usuario. */
export function rangeProblem(range: DateRange): string | null {
  const ok = (value: string | null) => value === null || /^\d{4}-\d{2}-\d{2}$/.test(value);
  if (!ok(range.from) || !ok(range.to)) return "Las fechas tienen que ser válidas.";
  if (range.from && range.to && range.from > range.to) return "La fecha de inicio es posterior a la final.";
  return null;
}
