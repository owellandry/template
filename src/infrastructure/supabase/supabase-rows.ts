import type { PaymentMethod } from "@/domain/checkout/checkout";
import type { Coupon, CouponKind } from "@/domain/coupon/coupon";
import type { Invoice } from "@/domain/order/invoice";
import type {
  NewOrderNotice,
  Order,
  OrderEvent,
  OrderItem,
  OrderStatus,
  PublicOrder,
  ReturnReason,
  ReturnRequest,
  ReturnStatus,
  ShippingMethod,
} from "@/domain/order/order";
import type { Motif, Product, ProductVariant, SupplierStock } from "@/domain/product/product";
import type { Supplier } from "@/domain/supplier/supplier";

export type VariantRow = {
  id: string;
  product_id: string;
  size: string;
  color: string;
  supplier_sku: string;
  cost_cents: number;
  price_cents: number;
  stock: number | null;
  position: number;
};

export type ProductRow = {
  id: string;
  supplier_id: string;
  name: string;
  slug: string;
  description: string;
  category: string;
  image_url: string;
  images: string[];
  stock: number | null;
  motif: Motif;
  swatch: string;
  supplier_sku: string;
  cost_cents: number;
  price_cents: number;
  lead_days: number;
  supplier_stock: SupplierStock;
  active: boolean;
  featured: boolean;
  archived?: boolean;
  created_at: string;
  product_variants?: VariantRow[];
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
  variant_id?: string | null;
  variant_label?: string;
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
  payment_ref?: string;
  shipping_method?: ShippingMethod;
  shipping_zone?: string;
  coupon_code?: string;
  discount_cents?: number;
  subtotal_cents: number;
  shipping_cents: number;
  total_cents: number;
  cost_cents: number;
  supplier_ref: string;
  tracking_number?: string | null;
  tracking_url?: string | null;
  tracking_carrier?: string | null;
  supplier_sent_at?: string | null;
  created_at: string;
  order_items?: ItemRow[];
  items?: ItemRow[];
  order_returns?: ReturnRow[] | ReturnRow | null;
  return_request?: ReturnRow | null;
};

export type ReturnRow = {
  id: string;
  reason: ReturnReason;
  comment: string;
  status: ReturnStatus;
  note: string;
  created_at: string;
  resolved_at: string | null;
};

export type CouponRow = {
  id: string;
  code: string;
  kind: CouponKind;
  value: number;
  min_subtotal_cents: number;
  expires_at: string | null;
  max_uses: number | null;
  used_count: number;
  active: boolean;
  created_at: string;
};

export type LookupRow = {
  number: string;
  status: OrderStatus;
  created_at: string;
  total_cents: number;
  customer_name: string;
  city: string;
  items: { name: string; qty: number }[];
  return_request?: Pick<ReturnRow, "reason" | "status" | "note" | "created_at"> | null;
};

export function toVariant(row: VariantRow): ProductVariant {
  return {
    id: row.id,
    size: row.size ?? "",
    color: row.color ?? "",
    supplierSku: row.supplier_sku,
    costCents: row.cost_cents,
    priceCents: row.price_cents,
    stock: row.stock ?? null,
  };
}

export function toVariantRow(variant: ProductVariant, productId: string, position: number): VariantRow {
  return {
    id: variant.id,
    product_id: productId,
    size: variant.size,
    color: variant.color,
    supplier_sku: variant.supplierSku,
    cost_cents: variant.costCents,
    price_cents: variant.priceCents,
    stock: variant.stock,
    position,
  };
}

export function toProduct(row: ProductRow): Product {
  return {
    id: row.id,
    supplierId: row.supplier_id,
    name: row.name,
    slug: row.slug,
    description: row.description,
    category: row.category,
    imageUrl: row.image_url ?? "",
    images: row.images?.length ? row.images : row.image_url ? [row.image_url] : [],
    stock: row.stock ?? null,
    variants: [...(row.product_variants ?? [])]
      .sort((a, b) => a.position - b.position)
      .map(toVariant),
    motif: row.motif,
    swatch: row.swatch,
    supplierSku: row.supplier_sku,
    costCents: row.cost_cents,
    priceCents: row.price_cents,
    leadDays: row.lead_days,
    supplierStock: row.supplier_stock,
    active: row.active,
    featured: row.featured,
    archived: row.archived === true,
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
    images: product.images,
    stock: product.stock,
    motif: product.motif,
    swatch: product.swatch,
    supplier_sku: product.supplierSku,
    cost_cents: product.costCents,
    price_cents: product.priceCents,
    lead_days: product.leadDays,
    supplier_stock: product.supplierStock,
    active: product.active,
    featured: product.featured,
    archived: product.archived === true,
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
    variantId: row.variant_id ?? null,
    variantLabel: row.variant_label ?? "",
    supplierId: row.supplier_id,
    name: row.name,
    supplierSku: row.supplier_sku,
    qty: row.qty,
    unitPriceCents: row.unit_price_cents,
    unitCostCents: row.unit_cost_cents,
  };
}

export function toReturn(row: ReturnRow): ReturnRequest {
  return {
    id: row.id,
    reason: row.reason,
    comment: row.comment ?? "",
    status: row.status,
    note: row.note ?? "",
    createdAt: row.created_at,
    resolvedAt: row.resolved_at ?? null,
  };
}

export function toCoupon(row: CouponRow): Coupon {
  return {
    id: row.id,
    code: row.code,
    kind: row.kind,
    value: row.value,
    minSubtotalCents: row.min_subtotal_cents,
    expiresAt: row.expires_at,
    maxUses: row.max_uses,
    usedCount: row.used_count,
    active: row.active,
    createdAt: row.created_at,
  };
}

export function toCouponRow(coupon: Coupon): CouponRow {
  return {
    id: coupon.id,
    code: coupon.code,
    kind: coupon.kind,
    value: coupon.value,
    min_subtotal_cents: coupon.minSubtotalCents,
    expires_at: coupon.expiresAt,
    max_uses: coupon.maxUses,
    used_count: coupon.usedCount,
    active: coupon.active,
    created_at: coupon.createdAt,
  };
}

export function toOrder(row: OrderRow): Order {
  const items = row.order_items ?? row.items ?? [];
  const returns = row.order_returns ?? row.return_request ?? null;
  const returnRow = Array.isArray(returns) ? (returns[0] ?? null) : returns;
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
    paymentRef: row.payment_ref ?? "",
    shippingMethod: row.shipping_method ?? "envio",
    shippingZone: row.shipping_zone ?? "",
    couponCode: row.coupon_code ?? "",
    subtotalCents: row.subtotal_cents,
    discountCents: row.discount_cents ?? 0,
    shippingCents: row.shipping_cents,
    totalCents: row.total_cents,
    costCents: row.cost_cents,
    supplierRef: row.supplier_ref ?? "",
    trackingNumber: row.tracking_number ?? "",
    trackingUrl: row.tracking_url ?? "",
    trackingCarrier: row.tracking_carrier ?? "",
    supplierSentAt: row.supplier_sent_at ?? null,
    createdAt: row.created_at,
    items: items.map(toItem),
    returnRequest: returnRow ? toReturn(returnRow) : null,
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
    returnRequest: row.return_request
      ? {
          reason: row.return_request.reason,
          status: row.return_request.status,
          note: row.return_request.note ?? "",
          createdAt: row.return_request.created_at,
        }
      : null,
  };
}

export type OrderEventRow = {
  id: string;
  order_id: string;
  actor: string;
  from_status: OrderStatus | null;
  to_status: OrderStatus;
  note: string;
  created_at: string;
};

export function toOrderEvent(row: OrderEventRow): OrderEvent {
  return {
    id: row.id,
    orderId: row.order_id,
    actor: row.actor ?? "",
    fromStatus: row.from_status ?? null,
    toStatus: row.to_status,
    note: row.note ?? "",
    createdAt: row.created_at,
  };
}

export type InvoiceRow = {
  id: string;
  order_id: string;
  series: string;
  number: number;
  vat_bp: number;
  issued_at: string;
};

export function toInvoice(row: InvoiceRow): Invoice {
  return {
    id: row.id,
    orderId: row.order_id,
    series: row.series,
    number: row.number,
    vatBp: row.vat_bp,
    issuedAt: row.issued_at,
  };
}

/** Fila nueva de `orders` que llega por Realtime: solo lo necesario para el aviso. */
export function toNewOrderNotice(row: Partial<OrderRow>): NewOrderNotice | null {
  if (typeof row.id !== "string" || typeof row.number !== "string") return null;
  return {
    id: row.id,
    number: row.number,
    customerName: row.customer_name ?? "",
    totalCents: row.total_cents ?? 0,
  };
}
