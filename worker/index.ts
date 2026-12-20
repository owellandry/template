import type { Env } from "./env";
import { createRateLimiter } from "./rate-limit";
import { withApiSecurity } from "./security";
import { handleSetup, json, type SetupDeps } from "./setup-api";

export type { Env } from "./env";

/** Dependencias por defecto: contadores en memoria del isolate. */
function defaultDeps(): SetupDeps {
  return {
    now: () => new Date(),
    requests: createRateLimiter({ limit: 60, windowMs: 60_000 }),
    failures: createRateLimiter({ limit: 5, windowMs: 10 * 60_000 }),
  };
}

/** Enrutador del Worker, sin estado global: se prueba con un KV falso. */
export async function handleRequest(request: Request, env: Env, deps: SetupDeps): Promise<Response> {
  const url = new URL(request.url);

  if (url.pathname === "/api/health") {
    return withApiSecurity(
      json({ ok: true, service: "casa-lote", time: deps.now().toISOString() }),
    );
  }

  if (url.pathname.startsWith("/api/setup")) {
    try {
      const response = await handleSetup(request, env, deps);
      if (response) return withApiSecurity(response);
    } catch {
      return withApiSecurity(json({ error: "Error interno del servidor." }, 500));
    }
  }

  return withApiSecurity(json({ error: "No existe esa ruta." }, 404));
}

const deps = defaultDeps();

export default {
  fetch(request: Request, env: Env): Promise<Response> {
    return handleRequest(request, env, deps);
  },
};
