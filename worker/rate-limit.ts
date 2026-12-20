export type RateLimitResult = { allowed: boolean; retryAfterSeconds: number };

export type RateLimiter = {
  /** Cuenta un intento para `key` y dice si sigue dentro del límite. */
  hit(key: string): RateLimitResult;
  /** Cuenta sin sumar (para saber si una clave ya está bloqueada). */
  peek(key: string): RateLimitResult;
  reset(key: string): void;
};

type Options = {
  limit: number;
  windowMs: number;
  now?: () => number;
};

const MAX_KEYS = 5_000;

/**
 * Límite de ventana fija en memoria, por clave (normalmente la IP).
 * Vive en un isolate del Worker: frena ráfagas y fuerza bruta casual, pero no
 * es un contador global. Para eso, usa el binding de rate limit de Cloudflare.
 */
export function createRateLimiter({ limit, windowMs, now = Date.now }: Options): RateLimiter {
  const entries = new Map<string, { count: number; resetAt: number }>();

  function prune(at: number): void {
    if (entries.size < MAX_KEYS) return;
    for (const [key, entry] of entries) {
      if (entry.resetAt <= at) entries.delete(key);
    }
    // Si sigue lleno, se vacía: es preferible a crecer sin tope.
    if (entries.size >= MAX_KEYS) entries.clear();
  }

  function result(entry: { count: number; resetAt: number } | undefined, at: number): RateLimitResult {
    if (!entry || entry.resetAt <= at) return { allowed: true, retryAfterSeconds: 0 };
    return {
      allowed: entry.count <= limit,
      retryAfterSeconds: Math.max(1, Math.ceil((entry.resetAt - at) / 1000)),
    };
  }

  return {
    hit(key) {
      const at = now();
      prune(at);
      const current = entries.get(key);
      const entry =
        current && current.resetAt > at ? current : { count: 0, resetAt: at + windowMs };
      entry.count += 1;
      entries.set(key, entry);
      return result(entry, at);
    },
    peek(key) {
      const at = now();
      const entry = entries.get(key);
      if (!entry || entry.resetAt <= at) return { allowed: true, retryAfterSeconds: 0 };
      return { allowed: entry.count < limit, retryAfterSeconds: result(entry, at).retryAfterSeconds };
    },
    reset(key) {
      entries.delete(key);
    },
  };
}
