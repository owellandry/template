import type { Order, OrderEvent, OrderStatus } from "./order";

/** Cancelar vale mientras el pedido siga abierto (el stock vuelve por el trigger). */
export function canCancel(status: OrderStatus): boolean {
  return status === "nuevo" || status === "pagado" || status === "al_proveedor" || status === "en_transito";
}

/** Reembolsar sin devolución pedida: ya se cobró y no está cerrado. Con devolución pendiente se usa su flujo. */
export function canRefund(order: Pick<Order, "status" | "returnRequest">): boolean {
  if (order.returnRequest?.status === "solicitada") return false;
  return order.status === "pagado" || order.status === "al_proveedor" || order.status === "en_transito" || order.status === "entregado";
}

/** El motivo es obligatorio al cancelar o reembolsar. */
export function requireReason(reason: string): string {
  const clean = reason.trim();
  if (clean.length < 3) throw new Error("Escribe el motivo (mínimo 3 caracteres).");
  if (clean.length > 300) throw new Error("El motivo es demasiado largo (300 como mucho).");
  return clean;
}

export function requiresReason(status: OrderStatus): boolean {
  return status === "cancelado" || status === "reembolsado";
}

export type TimelineEntry = {
  id: string;
  at: string;
  status: OrderStatus;
  from: OrderStatus | null;
  actor: string;
  note: string;
};

/** Línea de tiempo ordenada de más antigua a más reciente. Sin eventos guardados, deduce «recibido» del pedido. */
export function buildTimeline(order: Pick<Order, "id" | "status" | "createdAt">, events: OrderEvent[]): TimelineEntry[] {
  const own = events
    .filter((event) => event.orderId === order.id)
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  const entries: TimelineEntry[] = own.map((event) => ({
    id: event.id,
    at: event.createdAt,
    status: event.toStatus,
    from: event.fromStatus,
    actor: event.actor,
    note: event.note,
  }));
  if (!entries.some((entry) => entry.from === null)) {
    entries.unshift({ id: `${order.id}-alta`, at: order.createdAt, status: "nuevo", from: null, actor: "cliente", note: "" });
  }
  return entries;
}
