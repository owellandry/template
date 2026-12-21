import {
  backendChanged,
  isSetupComplete,
  migrateSetup,
  normalizeSetup,
  setupProblem,
  SETUP_VERSION,
  type SetupConfig,
} from "../src/domain/setup/setup-config";
import { bearerToken, isAdminJwt } from "./admin-auth";
import { timingSafeEqual } from "./crypto";
import type { Env, KvStore } from "./env";
import { clientKey, fail, json, readJsonBody, sameOrigin, tooMany } from "./http";
import type { RateLimiter } from "./rate-limit";

export const SETUP_KEY = "casa-lote:setup";

export type SetupDeps = {
  now: () => Date;
  /** Límite general de cada IP sobre /api/setup. */
  requests: RateLimiter;
  /** Límite de tokens fallidos por IP. */
  failures: RateLimiter;
  /** fetch para validar el JWT del admin (por defecto, el global). */
  fetch?: typeof fetch;
};

export { clientKey, json };

export async function loadInstalled(kv: KvStore): Promise<SetupConfig | null> {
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
  const known = ["/", "/verify", "/reset", "/config"];
  if (!known.includes(route)) return fail(404, "No existe esa ruta.");

  const method = request.method.toUpperCase();
  const allowed = route === "/" ? ["GET", "POST"] : route === "/config" ? ["PUT"] : ["POST"];
  if (!allowed.includes(method)) {
    return fail(405, "Método no permitido.", { allow: allowed.join(", ") });
  }

  // Leer el estado público (GET /api/setup) no se limita: la SPA lo pide en cada carga de página.
  if (!(route === "/" && method === "GET")) {
    const hit = deps.requests.hit(clientKey(request));
    if (!hit.allowed) return tooMany(hit.retryAfterSeconds);
  }

  if ((method === "POST" || method === "PUT") && !sameOrigin(request)) return fail(403, "Origen no permitido.");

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

  if (route === "/config") return updateConfig(request, env, deps, state);

  // /verify y POST /
  if (!state.ready || !kv) return fail(503, state.message ?? "El servidor no está listo para instalar.");
  if (await loadInstalled(kv)) return fail(409, "La tienda ya está instalada.");

  const parsed = await readJsonBody(request);
  if (!parsed.ok) return parsed.response;
  const body = parsed.body;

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

/**
 * PUT /api/setup/config: edita la configuración ya instalada (marca, envío, moneda, pagos).
 * - Con Supabase, solo un admin autenticado (JWT de Supabase en `Authorization: Bearer`).
 * - En modo demo no hay usuarios que autenticar: se exige el SETUP_TOKEN en el cuerpo (`token`).
 * - Cambiar el backend (modo, URL o clave) solo se acepta con `confirmBackendChange: true`.
 */
async function updateConfig(
  request: Request,
  env: Env,
  deps: SetupDeps,
  state: { ready: boolean; message?: string },
): Promise<Response> {
  const kv = env.SETUP_KV;
  if (!state.ready || !kv) return fail(503, state.message ?? "El servidor no está listo.");
  const installed = await loadInstalled(kv);
  if (!installed) return fail(409, "La tienda todavía no está instalada.", {}, "not_installed");

  const parsed = await readJsonBody(request);
  if (!parsed.ok) return parsed.response;
  const body = parsed.body;

  if (installed.data.mode === "supabase") {
    const token = bearerToken(request);
    const url = (env.SUPABASE_URL || installed.data.url).replace(/\/+$/, "");
    const anonKey = env.SUPABASE_ANON_KEY || installed.data.anonKey;
    const fetchFn = deps.fetch ?? fetch;
    let allowed = false;
    try {
      allowed = Boolean(token) && url !== "" && anonKey !== "" && (await isAdminJwt({ url, anonKey }, fetchFn, token as string));
    } catch {
      allowed = false;
    }
    if (!allowed) return fail(401, "Solo un administrador con sesión puede cambiar la configuración.");
  } else {
    const denied = await checkToken(request, env, body.token, deps);
    if (denied) return denied;
  }

  const config = migrateSetup(body.config);
  if (!config) return fail(400, "La configuración no es válida o es de una versión que no conozco.");
  const normalized = normalizeSetup({ ...config, version: SETUP_VERSION });
  const problem = setupProblem(normalized);
  if (problem) return fail(400, problem);

  if (backendChanged(installed, normalized) && body.confirmBackendChange !== true) {
    return fail(
      409,
      "Cambiar el backend (datos de demo o Supabase, URL o clave) necesita confirmación explícita.",
      {},
      "backend_change_requires_confirmation",
    );
  }

  const saved: SetupConfig = { ...normalized, completedAt: installed.completedAt };
  await kv.put(SETUP_KEY, JSON.stringify(saved));
  return json({ ok: true, config: saved });
}
