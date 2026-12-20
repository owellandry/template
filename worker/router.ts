import type { Env } from "./env";
import { fail, json } from "./http";
import { checkRate, createGroupLimiters, type GroupLimiters, type LimitGroup } from "./limits";
import { createLogger, type Logger } from "./logger";
import type { ErrorReporter } from "./reporter";
import type { SetupDeps } from "./setup-api";

/** Dependencias del Worker: las de la instalación más lo que se puede sustituir en tests. */
export type AppDeps = SetupDeps & {
  fetch?: typeof fetch;
  reporter?: ErrorReporter;
  logSink?: (line: string) => void;
  newId?: () => string;
  limiters?: GroupLimiters;
};

export type RouteContext = {
  request: Request;
  url: URL;
  env: Env;
  deps: AppDeps;
  params: Record<string, string>;
  requestId: string;
  log: Logger;
  fetchFn: typeof fetch;
};

export type Handler = (ctx: RouteContext) => Promise<Response> | Response;

export type Route = {
  method: string;
  /** Patrón con `:param` por segmento y `*` al final (resto de la ruta como `params["*"]`). */
  path: string;
  handler: Handler;
  /** Grupo de rate limit que se aplica antes del handler. */
  limit?: LimitGroup;
};

type Matched = { route: Route; params: Record<string, string> };

function matchPath(pattern: string, path: string): Record<string, string> | null {
  const p = pattern.split("/").filter(Boolean);
  const s = path.split("/").filter(Boolean);
  const params: Record<string, string> = {};
  for (let i = 0; i < p.length; i += 1) {
    const part = p[i] as string;
    if (part === "*") {
      params["*"] = s.slice(i).join("/");
      return s.length > i ? params : null;
    }
    const seg = s[i];
    if (seg === undefined) return null;
    if (part.startsWith(":")) params[part.slice(1)] = decodeURIComponent(seg);
    else if (part !== seg) return null;
  }
  return p.length === s.length ? params : null;
}

export type Router = {
  find(method: string, path: string): { match?: Matched; allowed: string[] };
};

export function createRouter(routes: Route[]): Router {
  return {
    find(method, path) {
      const allowed: string[] = [];
      for (const route of routes) {
        let params: Record<string, string> | null = null;
        try {
          params = matchPath(route.path, path);
        } catch {
          params = null;
        }
        if (!params) continue;
        if (route.method === method) return { match: { route, params }, allowed: [route.method] };
        allowed.push(route.method);
      }
      return { allowed };
    },
  };
}

/** Atiende una petición con el router: rate limit, errores y logs estructurados. */
export async function dispatch(router: Router, request: Request, env: Env, deps: AppDeps): Promise<Response> {
  const started = Date.now();
  const url = new URL(request.url);
  const requestId = deps.newId?.() ?? crypto.randomUUID();
  const log = createLogger(deps.logSink, { requestId });
  const fetchFn = deps.fetch ?? fetch;
  const method = request.method.toUpperCase();

  let routeName = "no-encontrada";
  let response: Response;
  try {
    const { match, allowed } = router.find(method === "HEAD" ? "GET" : method, url.pathname.replace(/\/+$/, "") || "/");
    if (!match) {
      response =
        allowed.length > 0
          ? fail(405, "Método no permitido.", { allow: allowed.join(", ") })
          : fail(404, "No existe esa ruta.");
    } else {
      routeName = match.route.path;
      if (match.route.limit) {
        const key = request.headers.get("cf-connecting-ip")?.trim() || "desconocida";
        const hit = await checkRate(match.route.limit, env, deps.limiters ?? emptyLimiters(deps), key);
        if (!hit.allowed) {
          const message = "Demasiados intentos. Espera un momento y vuelve a probar.";
          const headers = { "retry-after": String(hit.retryAfterSeconds) };
          // Pagos y newsletter hablan { error: código, message } (docs/contracts/payments.md y newsletter.md).
          response =
            match.route.limit === "payments" || match.route.limit === "newsletter"
              ? json({ error: "rate_limited", message }, 429, headers)
              : fail(429, message, headers);
          return finish(response, requestId, log, method, routeName, started);
        }
      }
      response = await match.route.handler({ request, url, env, deps, params: match.params, requestId, log, fetchFn });
    }
  } catch (error) {
    log.log("error", "unhandled", { route: routeName, message: error instanceof Error ? error.message : "desconocido" });
    await deps.reporter?.capture(error, { route: routeName, requestId }).catch(() => undefined);
    response = json({ error: "Error interno del servidor." }, 500);
  }
  return finish(response, requestId, log, method, routeName, started);
}

function finish(response: Response, requestId: string, log: Logger, method: string, route: string, started: number): Response {
  log.log(response.status >= 500 ? "error" : response.status >= 400 ? "warn" : "info", "request", {
    method,
    route,
    status: response.status,
    durationMs: Date.now() - started,
  });
  const headers = new Headers(response.headers);
  headers.set("x-request-id", requestId);
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
}

const fallbackLimiters = new WeakMap<AppDeps, GroupLimiters>();
function emptyLimiters(deps: AppDeps): GroupLimiters {
  let limiters = fallbackLimiters.get(deps);
  if (!limiters) {
    limiters = createGroupLimiters();
    fallbackLimiters.set(deps, limiters);
  }
  return limiters;
}
