import type { PaymentMethod } from "@/domain/checkout/checkout";
import type { Order, OrderItem, OrderStatus, PublicOrder } from "@/domain/order/order";
import type { Motif, Product, SupplierStock } from "@/domain/product/product";
import type { Supplier } from "@/domain/supplier/supplier";

export type ProductRow = {
  id: string;
  supplier_id: string;
  name: string;
  slug: string;
  description: string;
  category: string;
  image_url: string;
  motif: Motif;
  swatch: string;
  supplier_sku: string;
  cost_cents: number;
  price_cents: number;
  lead_days: number;
  supplier_stock: SupplierStock;
  active: boolean;
  featured: boolean;
  created_at: string;
};

export type SupplierRow = {
  id: string;
  name: string;
  contact_email: string;
  country: string;
  lead_days: number;
  notes: string;
  active: boolean;
  created_at: string;
};

export type ItemRow = {
  id: string;
  product_id: string;
  supplier_id: string;
  name: string;
  supplier_sku: string;
  qty: number;
  unit_price_cents: number;
  unit_cost_cents: number;
};

export type OrderRow = {
  id: string;
  number: string;
  status: OrderStatus;
  customer_name: string;
  customer_email: string;
  customer_phone: string;
  address_line: string;
  city: string;
  postal_code: string;
  country: string;
  notes: string;
  payment_method: PaymentMethod;
  subtotal_cents: number;
  shipping_cents: number;
  total_cents: number;
  cost_cents: number;
  supplier_ref: string;
  created_at: string;
  order_items?: ItemRow[];
  items?: ItemRow[];
};

export type LookupRow = {
  number: string;
  status: OrderStatus;
  created_at: string;
  total_cents: number;
  customer_name: string;
  city: string;
  items: { name: string; qty: number }[];
};

export function toProduct(row: ProductRow): Product {
  return {
    id: row.id,
    supplierId: row.supplier_id,
    name: row.name,
    slug: row.slug,
    description: row.description,
    category: row.category,
    imageUrl: row.image_url ?? "",
    motif: row.motif,
    swatch: row.swatch,
    supplierSku: row.supplier_sku,
    costCents: row.cost_cents,
    priceCents: row.price_cents,
    leadDays: row.lead_days,
    supplierStock: row.supplier_stock,
    active: row.active,
    featured: row.featured,
    createdAt: row.created_at,
  };
}

export function toProductRow(product: Product): ProductRow {
  return {
    id: product.id,
    supplier_id: product.supplierId,
    name: product.name,
    slug: product.slug,
    description: product.description,
    category: product.category,
    image_url: product.imageUrl,
    motif: product.motif,
    swatch: product.swatch,
    supplier_sku: product.supplierSku,
    cost_cents: product.costCents,
    price_cents: product.priceCents,
    lead_days: product.leadDays,
    supplier_stock: product.supplierStock,
    active: product.active,
    featured: product.featured,
    created_at: product.createdAt,
  };
}

export function toSupplier(row: SupplierRow): Supplier {
  return {
    id: row.id,
    name: row.name,
    contactEmail: row.contact_email,
    country: row.country,
    leadDays: row.lead_days,
    notes: row.notes ?? "",
    active: row.active,
    createdAt: row.created_at,
  };
}

export function toItem(row: ItemRow): OrderItem {
  return {
    id: row.id,
    productId: row.product_id,
    supplierId: row.supplier_id,
    name: row.name,
    supplierSku: row.supplier_sku,
    qty: row.qty,
    unitPriceCents: row.unit_price_cents,
    unitCostCents: row.unit_cost_cents,
  };
}

export function toOrder(row: OrderRow): Order {
  const items = row.order_items ?? row.items ?? [];
  return {
    id: row.id,
    number: row.number,
    status: row.status,
    customerName: row.customer_name,
    customerEmail: row.customer_email,
    customerPhone: row.customer_phone ?? "",
    addressLine: row.address_line,
    city: row.city,
    postalCode: row.postal_code,
    country: row.country,
    notes: row.notes ?? "",
    paymentMethod: row.payment_method,
    subtotalCents: row.subtotal_cents,
    shippingCents: row.shipping_cents,
    totalCents: row.total_cents,
    costCents: row.cost_cents,
    supplierRef: row.supplier_ref ?? "",
    createdAt: row.created_at,
    items: items.map(toItem),
  };
}

export function toPublicOrder(row: LookupRow): PublicOrder {
  return {
    number: row.number,
    status: row.status,
    createdAt: row.created_at,
    totalCents: row.total_cents,
    customerName: row.customer_name,
    city: row.city,
    items: row.items ?? [],
  };
}
