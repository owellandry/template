import type {
  CheckoutSessionRequest,
  CheckoutSessionResponse,
} from "@/domain/payment/contract";

/** Pasarela de pago con tarjeta (Stripe Checkout detrás del Worker). */
export type PaymentGateway = {
  /** `true` si la tienda tiene Stripe configurado en el Worker. */
  isAvailable: () => Promise<boolean>;
  createCheckoutSession: (request: CheckoutSessionRequest) => Promise<CheckoutSessionResponse>;
};
