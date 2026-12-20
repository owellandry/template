import type { OrderRepository } from "@/application/ports/order-repository";
import { assertBuyer } from "@/domain/checkout/checkout";
import { enabledPaymentMethods } from "@/domain/checkout/payment-methods";
import { payments } from "@/domain/shared/shop";
import type { Order, PublicOrder } from "@/domain/order/order";
import { quote } from "@/domain/pricing/pricing";
import type { DemoStore } from "./demo-store";

function toPublic(order: Order): PublicOrder {
  return {
    number: order.number,
    status: order.status,
    createdAt: order.createdAt,
    totalCents: order.totalCents,
    customerName: order.customerName,
    city: order.city,
    items: order.items.map((item) => ({ name: item.name, qty: item.qty })),
  };
}

function nextNumber(orders: Order[]): string {
  const seq = orders.reduce((max, order) => {
    const tail = Number(order.number.split("-").at(-1));
    return Number.isFinite(tail) ? Math.max(max, tail) : max;
  }, 1000);
  const now = new Date();
  const yy = String(now.getUTCFullYear()).slice(2);
  const mm = String(now.getUTCMonth() + 1).padStart(2, "0");
  return `CL-${yy}${mm}-${String(seq + 1).padStart(4, "0")}`;
}

export function createDemoOrderRepository(store: DemoStore): OrderRepository {
  return {
    async list() {
      return [...store.read().orders].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    },
    async place(input) {
      const buyer = assertBuyer(input);
      if (!enabledPaymentMethods(payments).includes(buyer.paymentMethod)) {
        throw new Error("Ese método de pago no está disponible en esta tienda.");
      }
      const db = store.read();
      const priced = quote(db.products, buyer.items);
      const order: Order = {
        id: crypto.randomUUID(),
        number: nextNumber(db.orders),
        status: "nuevo",
        customerName: buyer.customerName,
        customerEmail: buyer.customerEmail,
        customerPhone: buyer.customerPhone,
        addressLine: buyer.addressLine,
        city: buyer.city,
        postalCode: buyer.postalCode,
        country: buyer.country,
        notes: buyer.notes,
        paymentMethod: buyer.paymentMethod,
        subtotalCents: priced.subtotalCents,
        shippingCents: priced.shippingCents,
        totalCents: priced.totalCents,
        costCents: priced.costCents,
        supplierRef: "",
        createdAt: new Date().toISOString(),
        items: priced.lines.map((line) => ({
          id: crypto.randomUUID(),
          productId: line.product.id,
          supplierId: line.product.supplierId,
          name: line.product.name,
          supplierSku: line.product.supplierSku,
          qty: line.qty,
          unitPriceCents: line.product.priceCents,
          unitCostCents: line.product.costCents,
        })),
      };
      db.orders.unshift(order);
      store.write(db);
      return order;
    },
    async lookup(number, email) {
      const order = store
        .read()
        .orders.find(
          (entry) =>
            entry.number.toUpperCase() === number.trim().toUpperCase() &&
            entry.customerEmail === email.trim().toLowerCase(),
        );
      return order ? toPublic(order) : null;
    },
    async update(id, patch) {
      const db = store.read();
      const order = db.orders.find((entry) => entry.id === id);
      if (!order) throw new Error("Ese pedido ya no está.");
      order.status = patch.status;
      order.supplierRef = patch.supplierRef.trim().slice(0, 80);
      store.write(db);
    },
  };
}
