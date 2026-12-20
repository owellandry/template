/**
 * Cabeceras de seguridad. Las respuestas de la API las añade el Worker; los
 * archivos estáticos no pasan por él, así que `public/_headers` repite las
 * mismas (hay un test que comprueba que no se desincronizan).
 */

/**
 * CSP de la web: Supabase, las fuentes de Google que usa index.html, Stripe
 * (Checkout por redirección y Stripe.js) y Cloudflare Web Analytics, que solo
 * se carga si hay token y consentimiento (ver README).
 */
export const DOCUMENT_CSP = [
  "default-src 'self'",
  "script-src 'self' https://js.stripe.com https://static.cloudflareinsights.com",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src 'self' https://fonts.gstatic.com",
  "img-src 'self' data: https:",
  "connect-src 'self' https://*.supabase.co wss://*.supabase.co https://api.stripe.com https://checkout.stripe.com https://cloudflareinsights.com",
  "frame-src https://js.stripe.com https://checkout.stripe.com https://hooks.stripe.com",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self' https://checkout.stripe.com",
  "frame-ancestors 'none'",
].join("; ");

/** CSP de la API: no sirve nada que se pueda renderizar. */
export const API_CSP = "default-src 'none'; frame-ancestors 'none'; base-uri 'none'";

export const COMMON_SECURITY_HEADERS: Record<string, string> = {
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "Permissions-Policy": "camera=(), microphone=(), geolocation=(), payment=(self), usb=()",
  "Strict-Transport-Security": "max-age=31536000; includeSubDomains",
  "Cross-Origin-Opener-Policy": "same-origin",
};

export function securityHeaders(kind: "api" | "document"): Record<string, string> {
  return {
    ...COMMON_SECURITY_HEADERS,
    "Content-Security-Policy": kind === "api" ? API_CSP : DOCUMENT_CSP,
  };
}

/** Devuelve una copia de la respuesta con las cabeceras de seguridad de la API. */
export function withApiSecurity(response: Response): Response {
  const headers = new Headers(response.headers);
  for (const [name, value] of Object.entries(securityHeaders("api"))) headers.set(name, value);
  if (!headers.has("Cache-Control")) headers.set("Cache-Control", "no-store");
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}
