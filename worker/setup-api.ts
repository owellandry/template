import {
  isSetupComplete,
  migrateSetup,
  normalizeSetup,
  setupProblem,
  SETUP_VERSION,
  type SetupConfig,
} from "../src/domain/setup/setup-config";
import { timingSafeEqual } from "./crypto";
import type { Env, KvStore } from "./env";
import type { RateLimiter } from "./rate-limit";

export const SETUP_KEY = "casa-lote:setup";
const MAX_BODY_BYTES = 16 * 1024;

export type SetupDeps = {
  now: () => Date;
  /** Límite general de cada IP sobre /api/setup. */
  requests: RateLimiter;
  /** Límite de tokens fallidos por IP. */
  failures: RateLimiter;
};

export function json(body: unknown, status = 200, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...headers },
  });
}

function fail(status: number, error: string, headers: Record<string, string> = {}): Response {
  return json({ error }, status, headers);
}

function tooMany(retryAfterSeconds: number): Response {
  return fail(429, "Demasiados intentos. Espera un momento y vuelve a probar.", {
    "retry-after": String(retryAfterSeconds),
  });
}

export function clientKey(request: Request): string {
  return request.headers.get("cf-connecting-ip")?.trim() || "desconocida";
}

async function loadInstalled(kv: KvStore): Promise<SetupConfig | null> {
  const raw = await kv.get(SETUP_KEY);
  if (!raw) return null;
  try {
    const config = migrateSetup(JSON.parse(raw));
    return isSetupComplete(config) ? config : null;
  } catch {
    return null;
  }
}

/** Estado del almacén y del token: lo que el cliente necesita saber sin ver secretos. */
function readiness(env: Env): { ready: boolean; requiresToken: boolean; message?: string } {
  const dev = env.DEV_MODE === "true";
  const hasToken = Boolean(env.SETUP_TOKEN);
  if (!env.SETUP_KV) {
    return {
      ready: false,
      requiresToken: hasToken,
      message: "Falta el KV de la instalación. Declara el binding SETUP_KV en cloudflare.config.ts (mira el README).",
    };
  }
  if (!hasToken && !dev) {
    return {
      ready: false,
      requiresToken: true,
      message: "Falta el secreto SETUP_TOKEN del Worker. Créalo con `bunx cf workers secrets update SETUP_TOKEN` (mira el README).",
    };
  }
  return { ready: true, requiresToken: hasToken };
}

async function readJson(request: Request): Promise<{ ok: true; body: unknown } | { ok: false; response: Response }> {
  if (!(request.headers.get("content-type") ?? "").toLowerCase().includes("application/json")) {
    return { ok: false, response: fail(415, "La petición tiene que ser JSON.") };
  }
  const declared = Number(request.headers.get("content-length") ?? "0");
  if (declared > MAX_BODY_BYTES) return { ok: false, response: fail(413, "La petición es demasiado grande.") };
  const text = await request.text();
  if (text.length > MAX_BODY_BYTES) return { ok: false, response: fail(413, "La petición es demasiado grande.") };
  try {
    return { ok: true, body: JSON.parse(text) as unknown };
  } catch {
    return { ok: false, response: fail(400, "El cuerpo no es JSON válido.") };
  }
}

function sameOrigin(request: Request): boolean {
  const origin = request.headers.get("origin");
  if (!origin) return true;
  try {
    return new URL(origin).host === new URL(request.url).host;
  } catch {
    return false;
  }
}

async function checkToken(
  request: Request,
  env: Env,
  supplied: unknown,
  deps: SetupDeps,
): Promise<Response | null> {
  const key = clientKey(request);
  const blocked = deps.failures.peek(key);
  if (!blocked.allowed) return tooMany(blocked.retryAfterSeconds);

  const expected = env.SETUP_TOKEN;
  if (!expected) return null; // Solo llega aquí en dev (ver `readiness`).
  const ok = typeof supplied === "string" && supplied.length > 0 && (await timingSafeEqual(supplied, expected));
  if (ok) {
    deps.failures.reset(key);
    return null;
  }
  const result = deps.failures.hit(key);
  return result.allowed
    ? fail(401, "El token de instalación no es correcto.")
    : tooMany(result.retryAfterSeconds);
}

/** Atiende /api/setup*. Devuelve null si la ruta no es de la instalación. */
export async function handleSetup(request: Request, env: Env, deps: SetupDeps): Promise<Response | null> {
  const url = new URL(request.url);
  const path = url.pathname.replace(/\/+$/, "");
  if (path !== "/api/setup" && !path.startsWith("/api/setup/")) return null;

  const route = path.slice("/api/setup".length) || "/";
  const known = ["/", "/verify", "/reset"];
  if (!known.includes(route)) return fail(404, "No existe esa ruta.");

  const method = request.method.toUpperCase();
  const allowed = route === "/" ? ["GET", "POST"] : ["POST"];
  if (!allowed.includes(method)) {
    return fail(405, "Método no permitido.", { allow: allowed.join(", ") });
  }

  const hit = deps.requests.hit(clientKey(request));
  if (!hit.allowed) return tooMany(hit.retryAfterSeconds);

  if (method === "POST" && !sameOrigin(request)) return fail(403, "Origen no permitido.");

  const state = readiness(env);
  const kv = env.SETUP_KV;

  if (route === "/" && method === "GET") {
    const installed = kv ? await loadInstalled(kv) : null;
    return json({
      service: "casa-lote-setup",
      installed: installed !== null,
      ready: state.ready,
      requiresToken: state.requiresToken,
      message: state.message,
      // Configuración pública: no contiene secretos (la clave anon es pública por diseño).
      config: installed,
    });
  }

  if (route === "/reset") {
    if (env.DEV_MODE !== "true") return fail(403, "Reiniciar la instalación solo se puede en desarrollo.");
    if (!kv) return fail(503, state.message ?? "No hay KV.");
    await kv.delete(SETUP_KEY);
    return json({ ok: true });
  }

  // /verify y POST /
  if (!state.ready || !kv) return fail(503, state.message ?? "El servidor no está listo para instalar.");
  if (await loadInstalled(kv)) return fail(409, "La tienda ya está instalada.");

  const parsed = await readJson(request);
  if (!parsed.ok) return parsed.response;
  const body = typeof parsed.body === "object" && parsed.body !== null ? (parsed.body as Record<string, unknown>) : {};

  const denied = await checkToken(request, env, body.token, deps);
  if (denied) return denied;

  if (route === "/verify") return json({ ok: true });

  const config = migrateSetup(body.config);
  if (!config) return fail(400, "La configuración no es válida o es de una versión que no conozco.");
  const normalized = normalizeSetup({ ...config, version: SETUP_VERSION });
  const problem = setupProblem(normalized);
  if (problem) return fail(400, problem);

  // KV no tiene escritura condicional: se vuelve a mirar justo antes de escribir
  // para estrechar la carrera entre dos instalaciones simultáneas.
  if (await loadInstalled(kv)) return fail(409, "La tienda ya está instalada.");
  const saved: SetupConfig = { ...normalized, completedAt: deps.now().toISOString() };
  await kv.put(SETUP_KEY, JSON.stringify(saved));
  return json({ ok: true, config: saved }, 201);
}
