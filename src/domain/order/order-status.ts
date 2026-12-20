import type { OrderStatus } from "./order";

export function nextStatus(status: OrderStatus): OrderStatus | null {
  if (status === "nuevo") return "pagado";
  if (status === "pagado") return "al_proveedor";
  if (status === "al_proveedor") return "en_transito";
  if (status === "en_transito") return "entregado";
  return null;
}
