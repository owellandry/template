export type NewsletterInput = {
  email: string;
  /** Casilla de consentimiento explícito, sin marcar por defecto. */
  consent: boolean;
};

export type NewsletterSubscriber = {
  email: string;
  consentAt: string;
  /** Doble opt-in: pendiente hasta que haya emails transaccionales. */
  confirmed: boolean;
};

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
