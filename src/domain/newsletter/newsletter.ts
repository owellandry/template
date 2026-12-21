export type NewsletterInput = {
  email: string;
  /** Casilla de consentimiento explícito, sin marcar por defecto. */
  consent: boolean;
};

export type NewsletterSubscriber = {
  email: string;
  consentAt: string;
  /** Doble opt-in: pendiente hasta que el suscriptor pulsa el enlace del correo (en demo se confirma al instante). */
  confirmed: boolean;
};

/** Contrato con el Worker (ver docs/contracts/newsletter.md). */
export const NEWSLETTER_SUBSCRIBE_PATH = "/api/newsletter/subscribe";
export const NEWSLETTER_CONFIRM_PATH = "/api/newsletter/confirm";
export const NEWSLETTER_UNSUBSCRIBE_PATH = "/api/newsletter/unsubscribe";

/** Resultado del alta: `pending` = falta confirmar por correo; `confirmed` = ya está (demo). */
export type NewsletterSubscribeResult = { status: "pending" | "confirmed" };
export type NewsletterApiError = { error: "newsletter_disabled" | "invalid_request" | "rate_limited" | "provider_error"; message: string };

/** Páginas de la tienda a las que redirigen los enlaces del correo. */
export type NewsletterOutcome = "confirmado" | "baja" | "error";
export const NEWSLETTER_OUTCOMES: readonly NewsletterOutcome[] = ["confirmado", "baja", "error"];
export const newsletterOutcomePath = (outcome: NewsletterOutcome) => `/boletin/${outcome}`;

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function normalizeEmail(value: string): string {
  return value.trim().toLowerCase();
}

export function newsletterProblem(input: NewsletterInput): string | null {
  const email = normalizeEmail(input.email);
  if (!email) return "Escribe tu correo.";
  if (email.length > 254 || !EMAIL.test(email)) return "El correo no es válido.";
  if (!input.consent) return "Marca la casilla para aceptar recibir correos.";
  return null;
}
