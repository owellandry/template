import type { PaymentMethod } from "@/domain/checkout/checkout";
import type { AccountOrder, Address, AddressInput } from "@/domain/customer/customer";
import type { OrderStatus, ReturnReason, ReturnStatus, ShippingMethod } from "@/domain/order/order";

export type AddressRow = {
  id: string;
  label: string;
  full_name: string;
  phone: string;
  address_line: string;
  city: string;
  postal_code: string;
  country: string;
  is_default: boolean;
};

export function toAddress(row: AddressRow): Address {
  return {
    id: row.id,
    label: row.label,
    fullName: row.full_name,
    phone: row.phone,
    addressLine: row.address_line,
    city: row.city,
    postalCode: row.postal_code,
    country: row.country,
    isDefault: row.is_default,
  };
}

export function toAddressRow(input: AddressInput): Omit<AddressRow, "id"> {
  return {
    label: input.label,
    full_name: input.fullName,
    phone: input.phone,
    address_line: input.addressLine,
    city: input.city,
    postal_code: input.postalCode,
    country: input.country,
    is_default: input.isDefault,
  };
}

/** Lo que devuelve la RPC `my_orders()`. */
export type AccountOrderRow = {
  number: string;
  status: OrderStatus;
  created_at: string;
  payment_method: PaymentMethod;
  shipping_method: ShippingMethod;
  city: string;
  subtotal_cents: number;
  discount_cents: number;
  shipping_cents: number;
  total_cents: number;
  items: { name: string; variant_label: string; qty: number; unit_price_cents: number }[];
  return_request: { reason: ReturnReason; status: ReturnStatus; note: string; created_at: string } | null;
};

export function toAccountOrderFromRow(row: AccountOrderRow): AccountOrder {
  return {
    number: row.number,
    status: row.status,
    createdAt: row.created_at,
    paymentMethod: row.payment_method,
    shippingMethod: row.shipping_method,
    city: row.city,
    subtotalCents: row.subtotal_cents,
    discountCents: row.discount_cents,
    shippingCents: row.shipping_cents,
    totalCents: row.total_cents,
    items: row.items.map((item) => ({
      name: item.name,
      variantLabel: item.variant_label ?? "",
      qty: item.qty,
      unitPriceCents: item.unit_price_cents,
    })),
    returnRequest: row.return_request
      ? {
          reason: row.return_request.reason,
          status: row.return_request.status,
          note: row.return_request.note,
          createdAt: row.return_request.created_at,
        }
      : null,
  };
}
