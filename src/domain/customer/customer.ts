import type { PaymentMethod } from "@/domain/checkout/checkout";
import type { Order, OrderStatus, ReturnRequest, ShippingMethod } from "@/domain/order/order";
import { isEmail } from "@/domain/shared/text";

/** Cuenta de cliente (opcional: la compra como invitado sigue siempre disponible). */
export type CustomerSession = {
  id: string;
  email: string;
  name: string;
  phone: string;
};

export type RegisterInput = { name: string; email: string; password: string };

export type RegisterResult = {
  session: CustomerSession | null;
  /** El proveedor de identidad exige confirmar el correo antes de entrar. */
  needsConfirmation: boolean;
};

export const MIN_PASSWORD = 8;

export type Address = {
  id: string;
  /** «Casa», «Trabajo»… */
  label: string;
  fullName: string;
  phone: string;
  addressLine: string;
  city: string;
  postalCode: string;
  country: string;
  isDefault: boolean;
};

export type AddressInput = Omit<Address, "id"> & { id?: string };

export const MAX_ADDRESSES = 10;

export function emptyAddress(): AddressInput {
  return { label: "", fullName: "", phone: "", addressLine: "", city: "", postalCode: "", country: "España", isDefault: false };
}

export function passwordProblem(password: string): string | null {
  if (password.length < MIN_PASSWORD) return `La clave necesita al menos ${MIN_PASSWORD} caracteres.`;
  if (password.length > 72) return "La clave es demasiado larga (máximo 72 caracteres).";
  return null;
}

export function normalizeCustomerEmail(value: string): string {
  return value.trim().toLowerCase();
}

export function registrationProblem(input: RegisterInput): string | null {
  const name = input.name.trim();
  if (name.length < 2 || name.length > 80) return "Escribe tu nombre.";
  if (!isEmail(normalizeCustomerEmail(input.email))) return "El correo no es válido.";
  return passwordProblem(input.password);
}

export function loginProblem(email: string, password: string): string | null {
  if (!isEmail(normalizeCustomerEmail(email))) return "El correo no es válido.";
  if (!password) return "Escribe tu clave.";
  return null;
}

/** Limpia y valida una dirección. Devuelve el texto de error o la dirección normalizada. */
export function checkAddress(input: AddressInput): { ok: true; address: AddressInput } | { ok: false; message: string } {
  const address: AddressInput = {
    ...input,
    label: input.label.trim() || "Casa",
    fullName: input.fullName.trim(),
    phone: input.phone.trim(),
    addressLine: input.addressLine.trim(),
    city: input.city.trim(),
    postalCode: input.postalCode.trim(),
    country: input.country.trim() || "España",
  };
  if (address.label.length > 30) return { ok: false, message: "El nombre de la dirección es demasiado largo." };
  if (address.fullName.length < 2 || address.fullName.length > 80) return { ok: false, message: "Escribe el nombre de quien recibe." };
  if (address.phone.length > 30) return { ok: false, message: "El teléfono es demasiado largo." };
  if (address.addressLine.length < 4 || address.addressLine.length > 160) return { ok: false, message: "Escribe la dirección." };
  if (address.city.length < 2 || address.city.length > 80) return { ok: false, message: "Escribe la ciudad." };
  if (address.postalCode.length < 3 || address.postalCode.length > 12) return { ok: false, message: "Escribe el código postal." };
  if (address.country.length < 2 || address.country.length > 40) return { ok: false, message: "Escribe el país." };
  return { ok: true, address };
}

/** La dirección predeterminada, o la primera si ninguna lo es. */
export function defaultAddress(addresses: readonly Address[]): Address | null {
  return addresses.find((address) => address.isDefault) ?? addresses[0] ?? null;
}

export type CheckoutPrefill = {
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  addressLine: string;
  city: string;
  postalCode: string;
  country: string;
};

/** Datos con los que se precarga el pago: la sesión (nombre, correo) y la dirección elegida. */
export function checkoutPrefill(session: CustomerSession, address: Address | null): CheckoutPrefill {
  return {
    customerName: address?.fullName || session.name,
    customerEmail: session.email,
    customerPhone: address?.phone || session.phone,
    addressLine: address?.addressLine ?? "",
    city: address?.city ?? "",
    postalCode: address?.postalCode ?? "",
    country: address?.country ?? "España",
  };
}

/** Pedido tal como lo ve su dueño: sin costes del proveedor ni referencias internas. */
export type AccountOrder = {
  number: string;
  status: OrderStatus;
  createdAt: string;
  paymentMethod: PaymentMethod;
  shippingMethod: ShippingMethod;
  city: string;
  subtotalCents: number;
  discountCents: number;
  shippingCents: number;
  totalCents: number;
  items: { name: string; variantLabel: string; qty: number; unitPriceCents: number }[];
  returnRequest: Pick<ReturnRequest, "reason" | "status" | "note" | "createdAt"> | null;
};

export function toAccountOrder(order: Order): AccountOrder {
  return {
    number: order.number,
    status: order.status,
    createdAt: order.createdAt,
    paymentMethod: order.paymentMethod,
    shippingMethod: order.shippingMethod,
    city: order.city,
    subtotalCents: order.subtotalCents,
    discountCents: order.discountCents,
    shippingCents: order.shippingCents,
    totalCents: order.totalCents,
    items: order.items.map((item) => ({
      name: item.name,
      variantLabel: item.variantLabel,
      qty: item.qty,
      unitPriceCents: item.unitPriceCents,
    })),
    returnRequest: order.returnRequest
      ? {
          reason: order.returnRequest.reason,
          status: order.returnRequest.status,
          note: order.returnRequest.note,
          createdAt: order.returnRequest.createdAt,
        }
      : null,
  };
}
