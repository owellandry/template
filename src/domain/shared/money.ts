import { shop, type Currency } from "./shop";

/** `locale` es la etiqueta BCP 47 (por defecto es-ES); la infraestructura de i18n la puede cambiar. */
export function formatMoney(cents: number, currency: Currency, locale = "es-ES"): string {
  return new Intl.NumberFormat(locale, {
    style: "currency",
    currency,
  }).format(cents / 100);
}

/** Da formato con la moneda configurada en la tienda (por defecto, euros). */
export function euros(cents: number): string {
  return formatMoney(cents, shop.currency);
}

export function eurosToCents(value: string): number {
  const normalized = value.trim().replace(/\s/g, "").replace(",", ".");
  if (!/^\d+(\.\d{1,2})?$/.test(normalized)) {
    throw new Error("Escribe el importe en euros, por ejemplo 18,50.");
  }
  return Math.round(Number(normalized) * 100);
}

export function centsToInput(cents: number): string {
  return (cents / 100).toFixed(2).replace(".", ",");
}
