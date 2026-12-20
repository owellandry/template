import type { Order } from "./order";
import type { Supplier } from "@/domain/supplier/supplier";

export type SupplierPurchase = {
  supplierId: string;
  supplierName: string;
  contactEmail: string;
  text: string;
};

export function supplierPurchases(order: Order, suppliers: Supplier[]): SupplierPurchase[] {
  const groups = new Map<string, Order["items"]>();
  for (const item of order.items) {
    const list = groups.get(item.supplierId) ?? [];
    list.push(item);
    groups.set(item.supplierId, list);
  }

  return [...groups.entries()].map(([supplierId, items]) => {
    const supplier = suppliers.find((entry) => entry.id === supplierId);
    const lines = [
      `Pedido ${order.number} · Casa Lote`,
      `Proveedor: ${supplier?.name ?? "Proveedor sin ficha"}`,
    ];
    if (supplier?.contactEmail) lines.push(`Para: ${supplier.contactEmail}`);
    lines.push(
      "",
      "Enviar a:",
      order.customerName,
      order.addressLine,
      `${order.postalCode} ${order.city}`,
      order.country,
    );
    if (order.customerPhone) lines.push(`Teléfono: ${order.customerPhone}`);
    lines.push(
      `Correo del cliente: ${order.customerEmail}`,
      "",
      "Piezas:",
      ...items.map((item) => `- ${item.supplierSku} · ${item.name} · x${item.qty}`),
      "",
      order.notes ? `Nota del cliente: ${order.notes}` : "Sin nota del cliente.",
      "No incluyas el precio de venta ni publicidad de otra tienda.",
    );

    return {
      supplierId,
      supplierName: supplier?.name ?? "Proveedor sin ficha",
      contactEmail: supplier?.contactEmail ?? "",
      text: lines.join("\n"),
    };
  });
}
