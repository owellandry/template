import type { Order } from "./order";
import { fold } from "./order-filters";

export type CustomerSummary = {
  email: string;
  name: string;
  phone: string;
  orderCount: number;
  /** Suma de lo cobrado: no cuenta pedidos cancelados ni reembolsados. */
  totalSpentCents: number;
  lastOrderAt: string;
};

/** Agrupa los pedidos por correo (sin mayúsculas). Nombre y teléfono salen del pedido más reciente. */
export function aggregateCustomers(orders: Order[]): CustomerSummary[] {
  const byEmail = new Map<string, CustomerSummary>();
  for (const order of [...orders].sort((a, b) => a.createdAt.localeCompare(b.createdAt))) {
    const email = order.customerEmail.trim().toLowerCase();
    if (!email) continue;
    const spent = order.status === "cancelado" || order.status === "reembolsado" ? 0 : order.totalCents;
    const previous = byEmail.get(email);
    byEmail.set(email, {
      email,
      name: order.customerName,
      phone: order.customerPhone || previous?.phone || "",
      orderCount: (previous?.orderCount ?? 0) + 1,
      totalSpentCents: (previous?.totalSpentCents ?? 0) + spent,
      lastOrderAt: order.createdAt,
    });
  }
  return [...byEmail.values()].sort((a, b) => b.lastOrderAt.localeCompare(a.lastOrderAt));
}

export function searchCustomers(customers: CustomerSummary[], query: string): CustomerSummary[] {
  const needle = fold(query.trim());
  if (!needle) return customers;
  return customers.filter((customer) => fold(`${customer.name} ${customer.email} ${customer.phone}`).includes(needle));
}

export function ordersOfCustomer(orders: Order[], email: string): Order[] {
  const key = email.trim().toLowerCase();
  return orders
    .filter((order) => order.customerEmail.trim().toLowerCase() === key)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}
