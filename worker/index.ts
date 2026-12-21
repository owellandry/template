import { adminManifestEndpoint } from "./admin-manifest-api";
import { resendCustomerEmailEndpoint, supplierOrderEndpoint } from "./admin-emails-api";
import { handleEmailQueue, orderEventEndpoint, type QueueBatchLike } from "./emails-api";
import { handleScheduled } from "./cron";
import type { Env } from "./env";
import { healthEndpoint } from "./health";
import { serveImage, uploadImage } from "./images-api";
import { createGroupLimiters } from "./limits";
import { createRateLimiter } from "./rate-limit";
import { paymentsConfig, createCheckoutSession, stripeWebhook } from "./payments-api";
import { reporterFor } from "./reporter";
import { createRouter, dispatch, type AppDeps, type Handler, type Route } from "./router";
import { withApiSecurity } from "./security";
import { handleSetup } from "./setup-api";
import { fail } from "./http";
import { newsletterConfirm, newsletterSubscribe, newsletterUnsubscribe } from "./newsletter-api";
import { publicConfigEndpoint } from "./public-config";
import { robotsEndpoint, sitemapEndpoint } from "./sitemap-api";
import { searchEndpoint } from "./search-api";

export type { Env } from "./env";

/** Dependencias por defecto: contadores en memoria del isolate. */
function defaultDeps(): AppDeps {
  return {
    now: () => new Date(),
    requests: createRateLimiter({ limit: 60, windowMs: 60_000 }),
    failures: createRateLimiter({ limit: 5, windowMs: 10 * 60_000 }),
    limiters: createGroupLimiters(),
  };
}

const setupHandler: Handler = async (ctx) =>
  (await handleSetup(ctx.request, ctx.env, ctx.deps)) ?? fail(404, "No existe esa ruta.");

const SETUP_METHODS = ["GET", "POST", "PUT", "PATCH", "DELETE"];

/** Tabla de rutas de la API. Cada módulo exporta su handler; aquí solo se enlazan. */
export const routes: Route[] = [
  { method: "GET", path: "/api/health", handler: healthEndpoint },
  { method: "GET", path: "/api/public-config", handler: publicConfigEndpoint },
  { method: "POST", path: "/api/newsletter/subscribe", handler: newsletterSubscribe, limit: "newsletter" },
  { method: "GET", path: "/api/newsletter/confirm", handler: newsletterConfirm, limit: "newsletter" },
  { method: "GET", path: "/api/newsletter/unsubscribe", handler: newsletterUnsubscribe, limit: "newsletter" },
  // El estado público lo lee la SPA en cada carga de página (varias por minuto detrás de una misma IP): sin límite.
  { method: "GET", path: "/api/setup", handler: setupHandler },
  ...SETUP_METHODS.flatMap((method) => [
    ...(method === "GET" ? [] : [{ method, path: "/api/setup", handler: setupHandler, limit: "setup" as const }]),
    { method, path: "/api/setup/*", handler: setupHandler, limit: "setup" as const },
  ]),
  { method: "GET", path: "/api/payments/config", handler: paymentsConfig },
  { method: "POST", path: "/api/payments/checkout-session", handler: createCheckoutSession, limit: "payments" },
  { method: "POST", path: "/api/payments/webhook", handler: stripeWebhook },
  { method: "POST", path: "/api/emails/order-event", handler: orderEventEndpoint, limit: "emails" },
  { method: "POST", path: "/api/emails/supplier-order", handler: supplierOrderEndpoint, limit: "emails" },
  { method: "POST", path: "/api/admin/emails/order-event", handler: resendCustomerEmailEndpoint, limit: "emails" },
  { method: "POST", path: "/api/images", handler: uploadImage, limit: "images" },
  { method: "GET", path: "/images/*", handler: serveImage },
  { method: "GET", path: "/sitemap.xml", handler: sitemapEndpoint },
  { method: "GET", path: "/robots.txt", handler: robotsEndpoint },
  { method: "GET", path: "/api/admin-manifest", handler: adminManifestEndpoint },
  { method: "GET", path: "/api/search", handler: searchEndpoint, limit: "search" },
];

const router = createRouter(routes);

/** Enrutador del Worker, sin estado global: se prueba con un KV, R2 y fetch falsos. */
export async function handleRequest(request: Request, env: Env, deps: AppDeps): Promise<Response> {
  const full: AppDeps = { ...deps, reporter: deps.reporter ?? reporterFor(env, deps.fetch) };
  return withApiSecurity(await dispatch(router, request, env, full));
}

const deps = defaultDeps();

export default {
  fetch(request: Request, env: Env): Promise<Response> {
    return handleRequest(request, env, deps);
  },
  async scheduled(controller: { cron: string }, env: Env): Promise<void> {
    try {
      await handleScheduled(controller.cron, env);
    } catch (error) {
      await reporterFor(env).capture(error, { job: controller.cron });
      throw error;
    }
  },
  async queue(batch: QueueBatchLike, env: Env): Promise<void> {
    await handleEmailQueue(batch, env);
  },
};
