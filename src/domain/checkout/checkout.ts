import { isEmail } from "@/domain/shared/text";
import type { CartLine } from "@/domain/cart/cart";

export type PaymentMethod = "transferencia" | "contra_entrega" | "tarjeta";

export type CheckoutInput = {
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  addressLine: string;
  city: string;
  postalCode: string;
  country: string;
  notes: string;
  paymentMethod: PaymentMethod;
  /** El cliente recoge el pedido en la tienda: no hace falta dirección. */
  pickup?: boolean;
  couponCode?: string;
  items: CartLine[];
};

const payments = new Set<PaymentMethod>(["transferencia", "contra_entrega", "tarjeta"]);

export function assertBuyer(input: CheckoutInput): CheckoutInput {
  const customerName = input.customerName.trim();
  const customerEmail = input.customerEmail.trim().toLowerCase();
  const customerPhone = input.customerPhone.trim();
  const pickup = input.pickup === true;
  const addressLine = input.addressLine.trim() || (pickup ? "Recogida en tienda" : "");
  const city = input.city.trim() || (pickup ? "Recogida" : "");
  const postalCode = input.postalCode.trim() || (pickup ? "00000" : "");
  const country = input.country.trim() || "España";
  const notes = input.notes.trim();

  if (customerName.length < 2 || customerName.length > 80) {
    throw new Error("Escribe el nombre de quien recibe.");
  }
  if (!isEmail(customerEmail)) throw new Error("El correo no es válido.");
  if (customerPhone.length > 30) throw new Error("El teléfono es demasiado largo.");
  if (addressLine.length < 4 || addressLine.length > 160) {
    throw new Error("Escribe la dirección.");
  }
  if (city.length < 2 || city.length > 80) throw new Error("Escribe la ciudad.");
  if (postalCode.length < 3 || postalCode.length > 12) {
    throw new Error("Escribe el código postal.");
  }
  if (country.length < 2 || country.length > 40) throw new Error("Escribe el país.");
  if (notes.length > 500) throw new Error("La nota es demasiado larga.");
  if (!payments.has(input.paymentMethod)) throw new Error("Elige cómo vas a pagar.");

  return {
    ...input,
    customerName,
    customerEmail,
    customerPhone,
    addressLine,
    city,
    postalCode,
    country,
    notes,
    pickup,
    couponCode: (input.couponCode ?? "").trim().toUpperCase().replace(/\s+/g, ""),
  };
}
