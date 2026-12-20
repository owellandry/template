import type { OrderStatus, PaymentMethod, SupplierStock } from "./types";

export const statusMeta: Record<
  OrderStatus,
  { label: string; hint: string }
> = {
  nuevo: { label: "Nuevo", hint: "Falta confirmar el pago" },
  pagado: { label: "Pagado", hint: "Hay que mandarlo al proveedor" },
  al_proveedor: { label: "Con el proveedor", hint: "Esperando que salga" },
  en_transito: { label: "En tránsito", hint: "Ya va de camino" },
  entregado: { label: "Entregado", hint: "Cerrado" },
  cancelado: { label: "Cancelado", hint: "No se cumple" },
};

export const statusOrder: OrderStatus[] = [
  "nuevo",
  "pagado",
  "al_proveedor",
  "en_transito",
  "entregado",
];

export const stockLabel: Record<SupplierStock, string> = {
  disponible: "En el taller",
  bajo: "Quedan pocas",
  agotado: "Agotado",
};

export const paymentLabel: Record<PaymentMethod, string> = {
  transferencia: "Transferencia",
  contra_entrega: "Contra entrega",
};

export const motifLabel: Record<string, string> = {
  lamp: "Lámpara",
  cup: "Taza",
  notebook: "Cuaderno",
  soap: "Jabón",
  bag: "Bolsa",
  candle: "Vela",
  earring: "Pendientes",
  blanket: "Manta",
};

export function nextStatus(status: OrderStatus): OrderStatus | null {
  if (status === "nuevo") return "pagado";
  if (status === "pagado") return "al_proveedor";
  if (status === "al_proveedor") return "en_transito";
  if (status === "en_transito") return "entregado";
  return null;
}

export const nextStatusLabel: Record<OrderStatus, string> = {
  nuevo: "Marcar pagado",
  pagado: "Ya se lo mandé al proveedor",
  al_proveedor: "Marcar en tránsito",
  en_transito: "Marcar entregado",
  entregado: "",
  cancelado: "",
};
