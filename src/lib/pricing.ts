import type { CheckoutInput, PaymentMethod, Product } from "./types";
import { isEmail } from "./text";

// Mantén estos números iguales que en supabase/schema.sql.
export const FREE_SHIPPING_FROM_CENTS = 5000;
export const SHIPPING_CENTS = 490;

export type QuoteLine = {
  product: Product;
  qty: number;
  lineTotalCents: number;
  lineCostCents: number;
};

export type Quote = {
  lines: QuoteLine[];
  subtotalCents: number;
  costCents: number;
  shippingCents: number;
  totalCents: number;
};

export function shippingCentsFor(subtotalCents: number): number {
  if (subtotalCents <= 0) return 0;
  return subtotalCents >= FREE_SHIPPING_FROM_CENTS ? 0 : SHIPPING_CENTS;
}

export function quote(
  catalog: Product[],
  items: { productId: string; qty: number }[],
): Quote {
  if (items.length === 0) throw new Error("La cesta está vacía.");
  if (items.length > 30) throw new Error("Hay demasiadas líneas en la cesta.");

  const lines: QuoteLine[] = [];
  for (const item of items) {
    if (!Number.isInteger(item.qty) || item.qty < 1 || item.qty > 20) {
      throw new Error("La cantidad tiene que estar entre 1 y 20.");
    }
    const product = catalog.find((entry) => entry.id === item.productId);
    if (!product || !product.active) {
      throw new Error("Hay una pieza que ya no está a la venta.");
    }
    if (product.supplierStock === "agotado") {
      throw new Error(`Ahora mismo no hay «${product.name}» en el taller.`);
    }
    lines.push({
      product,
      qty: item.qty,
      lineTotalCents: product.priceCents * item.qty,
      lineCostCents: product.costCents * item.qty,
    });
  }

  const subtotalCents = lines.reduce((sum, line) => sum + line.lineTotalCents, 0);
  const costCents = lines.reduce((sum, line) => sum + line.lineCostCents, 0);
  const shippingCents = shippingCentsFor(subtotalCents);
  return {
    lines,
    subtotalCents,
    costCents,
    shippingCents,
    totalCents: subtotalCents + shippingCents,
  };
}

export function marginCents(priceCents: number, costCents: number): number {
  return priceCents - costCents;
}

export function marginPercent(priceCents: number, costCents: number): number {
  if (priceCents <= 0) return 0;
  return Math.round(((priceCents - costCents) / priceCents) * 100);
}

const payments = new Set<PaymentMethod>(["transferencia", "contra_entrega"]);

export function assertBuyer(input: CheckoutInput): CheckoutInput {
  const customerName = input.customerName.trim();
  const customerEmail = input.customerEmail.trim().toLowerCase();
  const customerPhone = input.customerPhone.trim();
  const addressLine = input.addressLine.trim();
  const city = input.city.trim();
  const postalCode = input.postalCode.trim();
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
  };
}
