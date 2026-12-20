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
  | "rate_limited"
  | "order_not_found"
  | "order_not_payable"
  | "invalid_request"
  | "provider_error";

export type PaymentApiError = { error: PaymentApiErrorCode; message: string };

/** Respuesta de `POST /api/payments/webhook` (200 también en eventos ignorados, para que Stripe no reintente). */
export type WebhookResponse = { received: true; applied: boolean; duplicate?: boolean };

/** Resultados de las RPC de Supabase (`mark_order_paid`, `release_unpaid_order`) y sus errores de Postgres. */
export const PAYMENT_RPC_MARK_PAID = "mark_order_paid";
export const PAYMENT_RPC_RELEASE = "release_unpaid_order";
export type PaymentRpcError = "order_not_found" | "order_not_payable" | "amount_mismatch";

/** Minutos mínimos que Stripe exige para `expires_at` (se pide uno de más). */
export const CHECKOUT_SESSION_TTL_MINUTES = 31;

/** Eventos de Stripe que el webhook del Worker tiene que tratar. */
export const STRIPE_WEBHOOK_EVENTS = [
  "checkout.session.completed",
  "checkout.session.async_payment_succeeded",
  "checkout.session.async_payment_failed",
  "checkout.session.expired",
] as const;

/** Eventos que significan "cobrado" y los que significan "no se cobrará: libera el pedido". */
export const STRIPE_PAID_EVENTS: readonly string[] = [
  "checkout.session.completed",
  "checkout.session.async_payment_succeeded",
];
export const STRIPE_RELEASE_EVENTS: readonly string[] = [
  "checkout.session.async_payment_failed",
  "checkout.session.expired",
];

export function isCheckoutSessionResponse(value: unknown): value is CheckoutSessionResponse {
  if (typeof value !== "object" || value === null) return false;
  const record = value as Record<string, unknown>;
  return typeof record.url === "string" && typeof record.sessionId === "string";
}
