import type { PaymentGateway } from "@/application/ports/payment-gateway";
import {
  CHECKOUT_SESSION_PATH,
  PAYMENTS_CONFIG_PATH,
  isCheckoutSessionResponse,
  type CheckoutSessionRequest,
  type PaymentApiError,
  type PaymentsConfigResponse,
} from "@/domain/payment/contract";

type Fetcher = (input: string, init?: RequestInit) => Promise<Response>;

/**
 * Stripe Checkout visto desde el navegador: nunca ve claves ni importes.
 * Llama al Worker, que crea la sesión con el importe real del pedido
 * (ver docs/contracts/payments.md).
 */
export function createStripeGateway(fetcher: Fetcher = (input, init) => fetch(input, init)): PaymentGateway {
  return {
    async isAvailable() {
      try {
        const response = await fetcher(PAYMENTS_CONFIG_PATH, { headers: { accept: "application/json" } });
        if (!response.ok) return false;
        const body = (await response.json()) as Partial<PaymentsConfigResponse>;
        return body.enabled === true;
      } catch {
        return false;
      }
    },
    async createCheckoutSession(request: CheckoutSessionRequest) {
      let response: Response;
      try {
        response = await fetcher(CHECKOUT_SESSION_PATH, {
          method: "POST",
          headers: { "content-type": "application/json", accept: "application/json" },
          body: JSON.stringify(request),
        });
      } catch {
        throw new Error("No pude conectar con el pago con tarjeta. Prueba otra vez o elige otro método.");
      }
      const body: unknown = await response.json().catch(() => null);
      if (!response.ok) {
        const message = (body as Partial<PaymentApiError> | null)?.message;
        throw new Error(message || "El pago con tarjeta no está disponible ahora mismo.");
      }
      if (!isCheckoutSessionResponse(body)) throw new Error("La pasarela de pago respondió algo inesperado.");
      return body;
    },
  };
}

/** Doble para tests y para el modo demo: no llama a nada y siempre dice que no está disponible. */
export function createFakeGateway(options: { available?: boolean } = {}): PaymentGateway & {
  requests: CheckoutSessionRequest[];
} {
  const requests: CheckoutSessionRequest[] = [];
  return {
    requests,
    async isAvailable() {
      return options.available === true;
    },
    async createCheckoutSession(request) {
      requests.push(request);
      return { url: `${request.successUrl}?fake=1`, sessionId: `cs_fake_${requests.length}` };
    },
  };
}
