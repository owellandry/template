import type { CheckoutInput } from "@/domain/checkout/checkout";
import type { Order, OrderStatus, PublicOrder } from "@/domain/order/order";

export type OrderRepository = {
  list: () => Promise<Order[]>;
  place: (input: CheckoutInput) => Promise<Order>;
  lookup: (number: string, email: string) => Promise<PublicOrder | null>;
  update: (id: string, patch: { status: OrderStatus; supplierRef: string }) => Promise<void>;
};
