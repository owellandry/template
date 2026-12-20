import type { CheckoutInput } from "@/domain/checkout/checkout";
import type { Order, OrderStatus, PublicOrder, ReturnReason } from "@/domain/order/order";

export type ReturnDecision = "reembolsar" | "rechazar";

export type OrderRepository = {
  list: () => Promise<Order[]>;
  place: (input: CheckoutInput) => Promise<Order>;
  lookup: (number: string, email: string) => Promise<PublicOrder | null>;
  update: (id: string, patch: { status: OrderStatus; supplierRef: string }) => Promise<void>;
  /** El cliente pide devolver un pedido entregado. */
  requestReturn: (
    number: string,
    email: string,
    input: { reason: ReturnReason; comment: string },
  ) => Promise<void>;
  /** El admin resuelve la devolución: reembolsar o rechazar. */
  resolveReturn: (orderId: string, decision: ReturnDecision, note: string) => Promise<void>;
};
