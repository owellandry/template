import type { PaymentMethod } from "@/domain/checkout/checkout";

export type OrderStatus =
  | "nuevo"
  | "pagado"
  | "al_proveedor"
  | "en_transito"
  | "entregado"
  | "cancelado";

export type OrderItem = {
  id: string;
  productId: string;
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
  subtotalCents: number;
  shippingCents: number;
  totalCents: number;
  costCents: number;
  supplierRef: string;
  createdAt: string;
  items: OrderItem[];
};

export type PublicOrder = {
  number: string;
  status: OrderStatus;
  createdAt: string;
  totalCents: number;
  customerName: string;
  city: string;
  items: { name: string; qty: number }[];
};
