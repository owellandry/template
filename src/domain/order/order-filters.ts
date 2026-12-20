import type { Order, OrderStatus } from "./order";

export type StatusFilter = "todos" | OrderStatus;

export type OrderFilters = {
  query: string;
  status: StatusFilter;
  /** Fecha `YYYY-MM-DD` (inclusive) o vacío. */
  from: string;
  to: string;
};

export const emptyOrderFilters: OrderFilters = { query: "", status: "todos", from: "", to: "" };

const STATUSES: readonly string[] = [
  "nuevo",
  "pagado",
  "al_proveedor",
  "en_transito",
  "entregado",
  "cancelado",
  "devolucion",
  "reembolsado",
];

const DAY = /^\d{4}-\d{2}-\d{2}$/;

function validDay(value: string | null): string {
  if (!value || !DAY.test(value)) return "";
  return Number.isNaN(new Date(`${value}T00:00:00`).getTime()) ? "" : value;
}

/** Lee los filtros de la URL; lo que no se entiende se ignora. */
export function parseOrderFilters(params: URLSearchParams): OrderFilters {
  const status = params.get("estado") ?? "todos";
  return {
    query: (params.get("q") ?? "").slice(0, 80),
    status: STATUSES.includes(status) ? (status as OrderStatus) : "todos",
    from: validDay(params.get("desde")),
    to: validDay(params.get("hasta")),
  };
}

/** Solo escribe en la URL lo que se aparta del valor por defecto. */
export function orderFiltersToParams(filters: OrderFilters): URLSearchParams {
  const params = new URLSearchParams();
  if (filters.query.trim()) params.set("q", filters.query.trim());
  if (filters.status !== "todos") params.set("estado", filters.status);
  if (filters.from) params.set("desde", filters.from);
  if (filters.to) params.set("hasta", filters.to);
  return params;
}

/** Minúsculas y sin tildes, para que «leon» encuentre «León». */
export function fold(value: string): string {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
}

export function filterOrders(orders: Order[], filters: OrderFilters): Order[] {
  const needle = fold(filters.query.trim());
  const from = filters.from ? new Date(`${filters.from}T00:00:00`).getTime() : null;
  const to = filters.to ? new Date(`${filters.to}T23:59:59.999`).getTime() : null;
  return orders.filter((order) => {
    if (filters.status !== "todos" && order.status !== filters.status) return false;
    const created = new Date(order.createdAt).getTime();
    if (from !== null && created < from) return false;
    if (to !== null && created > to) return false;
    if (!needle) return true;
    return fold(`${order.number} ${order.customerName} ${order.customerEmail}`).includes(needle);
  });
}

/** Estados a los que se puede llevar un lote desde la lista. */
export const bulkTargets: { status: OrderStatus; label: string }[] = [
  { status: "pagado", label: "Marcar pagados" },
  { status: "al_proveedor", label: "Marcar con el proveedor" },
  { status: "en_transito", label: "Marcar enviados" },
  { status: "entregado", label: "Marcar entregados" },
  { status: "cancelado", label: "Cancelar" },
];

const FLOW: OrderStatus[] = ["nuevo", "pagado", "al_proveedor", "en_transito", "entregado"];
const CLOSED: OrderStatus[] = ["cancelado", "devolucion", "reembolsado"];

/** Un lote solo avanza pedidos abiertos (o los cancela): no reabre ni retrocede. */
export function canBulkChange(order: Order, target: OrderStatus): boolean {
  if (order.status === target || CLOSED.includes(order.status)) return false;
  if (target === "cancelado") return order.status !== "entregado";
  const from = FLOW.indexOf(order.status);
  const to = FLOW.indexOf(target);
  return from >= 0 && to > from;
}
