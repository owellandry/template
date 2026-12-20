/**
 * Configuración de venta del despliegue: moneda, envío y métodos de pago.
 * Es la única fuente de estos números: `pricing.ts` y el checkout leen de aquí,
 * y el instalador los copia a `shop_settings` en Supabase.
 */
export const CURRENCIES = ["EUR", "USD", "GBP", "MXN"] as const;
export type Currency = (typeof CURRENCIES)[number];

export type ShippingSettings = {
  currency: Currency;
  shippingCents: number;
  freeShippingFromCents: number;
};

export type PaymentSettings = {
  transferEnabled: boolean;
  cashOnDeliveryEnabled: boolean;
};

export const defaultShippingSettings: Readonly<ShippingSettings> = {
  currency: "EUR",
  shippingCents: 490,
  freeShippingFromCents: 5000,
};

export const defaultPaymentSettings: Readonly<PaymentSettings> = {
  transferEnabled: true,
  cashOnDeliveryEnabled: true,
};

export const shop: ShippingSettings = { ...defaultShippingSettings };
export const payments: PaymentSettings = { ...defaultPaymentSettings };

export function applyShop(next: Partial<ShippingSettings>): void {
  Object.assign(shop, next);
}

export function applyPayments(next: Partial<PaymentSettings>): void {
  Object.assign(payments, next);
}

export function isCurrency(value: unknown): value is Currency {
  return typeof value === "string" && (CURRENCIES as readonly string[]).includes(value);
}
