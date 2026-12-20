/**
 * Contrato entre la tienda y el Worker para el pago con tarjeta.
 * Descrito con todo detalle en docs/contracts/payments.md.
 */
export const CHECKOUT_SESSION_PATH = "/api/payments/checkout-session";
export const PAYMENTS_CONFIG_PATH = "/api/payments/config";

/** `GET /api/payments/config` → ¿tiene el Worker las claves de Stripe? */
export type PaymentsConfigResponse = { enabled: boolean };

/** `POST /api/payments/checkout-session`. El Worker busca el pedido y cobra SU importe, no uno que mande el cliente. */
export type CheckoutSessionRequest = {
  orderNumber: string;
  /** Correo del pedido: hace de segundo factor para que nadie pague (ni vea) pedidos ajenos. */
  email: string;
  successUrl: string;
  cancelUrl: string;
};

export type CheckoutSessionResponse = {
  /** Dirección de Stripe Checkout a la que hay que redirigir al cliente. */
  url: string;
  sessionId: string;
};

export type PaymentApiErrorCode =
  | "stripe_disabled"
  | "order_not_found"
  | "order_not_payable"
  | "invalid_request"
  | "provider_error";

export type PaymentApiError = { error: PaymentApiErrorCode; message: string };

/** Eventos de Stripe que el webhook del Worker tiene que tratar. */
export const STRIPE_WEBHOOK_EVENTS = [
  "checkout.session.completed",
  "checkout.session.async_payment_succeeded",
  "checkout.session.async_payment_failed",
  "checkout.session.expired",
] as const;

export function isCheckoutSessionResponse(value: unknown): value is CheckoutSessionResponse {
  if (typeof value !== "object" || value === null) return false;
  const record = value as Record<string, unknown>;
  return typeof record.url === "string" && typeof record.sessionId === "string";
}
