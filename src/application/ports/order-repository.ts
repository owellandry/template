import type { CheckoutInput } from "@/domain/checkout/checkout";
import type { Invoice } from "@/domain/order/invoice";
import type {
  NewOrderNotice,
  Order,
  OrderEvent,
  OrderPatch,
  PublicOrder,
  ReturnReason,
} from "@/domain/order/order";

export type ReturnDecision = "reembolsar" | "rechazar";

export type OrderRepository = {
  list: () => Promise<Order[]>;
  place: (input: CheckoutInput) => Promise<Order>;
  lookup: (number: string, email: string) => Promise<PublicOrder | null>;
  update: (id: string, patch: OrderPatch) => Promise<void>;
  /** El cliente pide devolver un pedido entregado. */
  requestReturn: (
    number: string,
    email: string,
    input: { reason: ReturnReason; comment: string },
  ) => Promise<void>;
  /** El admin resuelve la devolución: reembolsar o rechazar. */
  resolveReturn: (orderId: string, decision: ReturnDecision, note: string) => Promise<void>;
  /** Historial de estados: de un pedido o, sin id, de todos (para estadísticas de proveedor). */
  events: (orderId?: string) => Promise<OrderEvent[]>;
  /** La factura del pedido, si ya se emitió. */
  getInvoice: (orderId: string) => Promise<Invoice | null>;
  /** Emite la factura con numeración correlativa; si ya existe devuelve la misma. */
  issueInvoice: (orderId: string, vatBp: number) => Promise<Invoice>;
  /** Manda el pedido al taller por email (Worker) y anota la fecha de envío. */
  sendToSupplier: (orderId: string, supplierId: string) => Promise<{ sentAt: string; simulated: boolean }>;
  /** Reenvía al cliente el email de un evento (Worker, solo admin). */
  resendCustomerEmail: (orderId: string, event: string) => Promise<{ simulated: boolean }>;
  /** Avisa de pedidos nuevos en tiempo real. Devuelve la función para dejar de escuchar. */
  subscribeNew: (onNew: (notice: NewOrderNotice) => void) => () => void;
};
