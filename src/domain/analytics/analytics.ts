/** Configuración pública que el Worker publica en `GET /api/public-config`. */
export const PUBLIC_CONFIG_PATH = "/api/public-config";

export type PublicConfig = {
  /** Token de Cloudflare Web Analytics (público por diseño), o null si no hay. */
  analyticsToken: string | null;
};

/** Los tokens de Cloudflare son hexadecimales; se valida antes de ponerlos en un atributo del DOM. */
const TOKEN_PATTERN = /^[a-f0-9]{16,64}$/i;

export function sanitizeAnalyticsToken(value: unknown): string | null {
  return typeof value === "string" && TOKEN_PATTERN.test(value.trim()) ? value.trim() : null;
}

export function parsePublicConfig(value: unknown): PublicConfig {
  const record = typeof value === "object" && value !== null ? (value as Record<string, unknown>) : {};
  return { analyticsToken: sanitizeAnalyticsToken(record.analyticsToken) };
}

export const ANALYTICS_SCRIPT_SRC = "https://static.cloudflareinsights.com/beacon.min.js";
export const ANALYTICS_SCRIPT_ID = "cf-web-analytics";
