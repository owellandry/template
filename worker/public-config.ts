import type { PublicConfig } from "../src/domain/analytics/analytics";
import { sanitizeAnalyticsToken } from "../src/domain/analytics/analytics";
import { json } from "./http";
import type { RouteContext } from "./router";

/** GET /api/public-config: ajustes públicos del despliegue (nada secreto). */
export function publicConfigEndpoint(ctx: RouteContext): Response {
  const body: PublicConfig = { analyticsToken: sanitizeAnalyticsToken(ctx.env.CF_ANALYTICS_TOKEN) };
  return json(body, 200, { "cache-control": "public, max-age=300" });
}
