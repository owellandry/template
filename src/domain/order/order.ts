import type { PaymentMethod } from "@/domain/checkout/checkout";

export type OrderStatus =
  | "nuevo"
  | "pagado"
  | "al_proveedor"
  | "en_transito"
  | "entregado"
  | "cancelado"
  | "devolucion"
  | "reembolsado";

export type ShippingMethod = "envio" | "recogida";

export type ReturnReason = "defectuoso" | "no_es_lo_esperado" | "talla" | "llego_tarde" | "otro";
export type ReturnStatus = "solicitada" | "reembolsada" | "rechazada";

export type ReturnRequest = {
  id: string;
  reason: ReturnReason;
  comment: string;
  status: ReturnStatus;
  /** Respuesta de la tienda al resolver. */
  note: string;
  createdAt: string;
  resolvedAt: string | null;
};

export type OrderItem = {
  id: string;
  productId: string;
  variantId: string | null;
  /** «M · Azul», o vacío si la pieza no tiene variantes. */
  variantLabel: string;
  supplierId: string;
  name: string;
  supplierSku: string;
  qty: number;
  unitPriceCents: number;
  unitCostCents: number;
};

export type Order = {
  id: string;
  number: string;
  status: OrderStatus;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  addressLine: string;
  city: string;
  postalCode: string;
  country: string;
  notes: string;
  paymentMethod: PaymentMethod;
  /** Referencia del pago con tarjeta (la rellena el webhook). */
  paymentRef: string;
  shippingMethod: ShippingMethod;
  shippingZone: string;
  couponCode: string;
  subtotalCents: number;
  discountCents: number;
  shippingCents: number;
  totalCents: number;
  costCents: number;
  supplierRef: string;
  /** Seguimiento del envío: lo usa el email de «pedido enviado». */
  trackingNumber: string;
  trackingUrl: string;
  trackingCarrier: string;
  /** Cuándo se mandó el pedido al taller desde la app (null si todavía no). */
  supplierSentAt: string | null;
  createdAt: string;
  items: OrderItem[];
  returnRequest: ReturnRequest | null;
};

export type PublicOrder = {
  number: string;
  status: OrderStatus;
  createdAt: string;
  totalCents: number;
  customerName: string;
  city: string;
  items: { name: string; qty: number }[];
  returnRequest: Pick<ReturnRequest, "reason" | "status" | "note" | "createdAt"> | null;
};

/** Lo que el panel puede cambiar de un pedido. `note` es el motivo y queda en el historial. */
export type OrderPatch = {
  status: OrderStatus;
  supplierRef: string;
  note?: string;
  trackingNumber?: string;
  trackingUrl?: string;
  trackingCarrier?: string;
};

/** Una fila del historial de estados de un pedido. */
export type OrderEvent = {
  id: string;
  orderId: string;
  /** Correo de quien lo hizo, o «cliente» / «sistema». */
  actor: string;
  fromStatus: OrderStatus | null;
  toStatus: OrderStatus;
  note: string;
  createdAt: string;
};

/** Aviso de un pedido recién entrado (Realtime): lo mínimo para avisar al admin. */
export type NewOrderNotice = { id: string; number: string; customerName: string; totalCents: number };
