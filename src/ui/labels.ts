import type { PaymentMethod } from "@/domain/checkout/checkout";
import type { OrderStatus } from "@/domain/order/order";
import type { SupplierStock } from "@/domain/product/product";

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
  devolucion: { label: "Devolución", hint: "El cliente ha pedido devolverlo" },
  reembolsado: { label: "Reembolsado", hint: "Devuelto y reembolsado" },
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
  tarjeta: "Tarjeta",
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

export const nextStatusLabel: Record<OrderStatus, string> = {
  nuevo: "Marcar pagado",
  pagado: "Ya se lo mandé al proveedor",
  al_proveedor: "Marcar en tránsito",
  en_transito: "Marcar entregado",
  entregado: "",
  cancelado: "",
  devolucion: "",
  reembolsado: "",
};
