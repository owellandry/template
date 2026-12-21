import type { Env, RateLimitBinding } from "./env";
import { createRateLimiter, type RateLimiter, type RateLimitResult } from "./rate-limit";

export type LimitGroup = "setup" | "payments" | "images" | "emails" | "newsletter" | "search";

const BINDINGS: Record<LimitGroup, keyof Env> = {
  setup: "RL_SETUP",
  payments: "RL_PAYMENTS",
  images: "RL_IMAGES",
  emails: "RL_EMAILS",
  newsletter: "RL_NEWSLETTER",
  search: "RL_SEARCH",
};

const MEMORY_LIMITS: Record<LimitGroup, { limit: number; windowMs: number }> = {
  setup: { limit: 60, windowMs: 60_000 },
  payments: { limit: 20, windowMs: 60_000 },
  images: { limit: 30, windowMs: 60_000 },
  emails: { limit: 120, windowMs: 60_000 },
  newsletter: { limit: 10, windowMs: 60_000 },
  search: { limit: 30, windowMs: 60_000 },
};

export type GroupLimiters = Record<LimitGroup, RateLimiter>;

export function createGroupLimiters(now?: () => number): GroupLimiters {
  const make = (group: LimitGroup): RateLimiter => createRateLimiter({ ...MEMORY_LIMITS[group], now });
  return { setup: make("setup"), payments: make("payments"), images: make("images"), emails: make("emails"), newsletter: make("newsletter"), search: make("search") };
}

/**
 * Cuenta una petición. Usa el binding de rate limit de Cloudflare si existe
 * (contador por ubicación o global, según la config) y, si no, el limitador en
 * memoria del isolate. Si el binding falla, también cae a memoria.
 */
export async function checkRate(
  group: LimitGroup,
  env: Env,
  limiters: GroupLimiters,
  key: string,
): Promise<RateLimitResult> {
  const binding = env[BINDINGS[group]] as RateLimitBinding | undefined;
  // /api/setup ya cuenta sus propios intentos en memoria (deps.requests): aquí solo se suma el binding.
  if (group === "setup" && !binding) return { allowed: true, retryAfterSeconds: 0 };
  if (binding) {
    try {
      const { success } = await binding.limit({ key: `${group}:${key}` });
      return { allowed: success, retryAfterSeconds: success ? 0 : 10 };
    } catch {
      // Cae al limitador en memoria.
    }
  }
  return limiters[group].hit(key);
}
