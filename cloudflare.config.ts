import { bindings, defineConfig, triggers } from "@cloudflare/config/public";

/** Variables de entorno del proceso que lanza `cf deploy` (CI o tu terminal). */
const processEnv: Record<string, string | undefined> =
  (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env ?? {};

/**
 * Funciones opcionales del Worker, separadas por comas en CASA_LOTE_FEATURES:
 *   payments  secretos de Stripe y del service role (pago con tarjeta)
 *   emails    secreto del webhook de emails y clave de Resend
 *   queue     cola de emails (Cloudflare Queues) y su consumidor
 *   images    bucket de R2 para imágenes de producto
 *   sentry    DSN de Sentry
 *   stock     service role para el cron de sincronización de stock con feeds CSV de proveedores
 *   ai        Workers AI (búsqueda semántica en /api/search)
 * Sin ellas el Worker despliega solo con lo básico (instalación, health, sitemap, cron).
 * Cada función declarada exige que su secreto exista: mira docs/deploy.md.
 */
const features = new Set(
  (processEnv.CASA_LOTE_FEATURES ?? "")
    .split(",")
    .map((name) => name.trim())
    .filter(Boolean),
);

function textIf(value: string | undefined) {
  return value ? bindings.text(value) : undefined;
}

export default defineConfig((ctx) => {
  // Entornos: `cf deploy --mode staging` despliega casa-lote-staging; sin --mode, producción.
  const staging = ctx.mode === "staging";
  const suffix = staging ? "-staging" : "";
  const domain = processEnv.CASA_LOTE_DOMAIN;
  const withSecrets = features.has("payments") || features.has("emails") || features.has("stock");

  return {
    worker: {
      name: `casa-lote${suffix}`,
      compatibilityDate: "2026-12-20",
      entrypoint: "./worker/index.ts",
      assets: {
        notFoundHandling: "single-page-application",
        // La API, las imágenes de R2, el sitemap y robots.txt pasan por el Worker; el resto, estáticos.
        runWorkerFirst: ["/api/*", "/images/*", "/sitemap.xml", "/robots.txt"],
      },
      // Dominio propio: CASA_LOTE_DOMAIN=tienda.ejemplo.com (en staging, otro dominio).
      domains: domain ? [domain] : undefined,
      triggers: [
        // Limpieza diaria y recordatorios de pedidos pendientes (worker/cron.ts).
        triggers.scheduled({ schedule: "0 3 * * *" }),
        triggers.scheduled({ schedule: "0 9 * * *" }),
        // Sincronización de stock con los feeds CSV de los proveedores (worker/stock-sync.ts).
        triggers.scheduled({ schedule: "30 4 * * *" }),
        features.has("queue") ? triggers.queue({ name: `casa-lote-emails${suffix}` }) : undefined,
      ].filter((trigger) => trigger !== undefined),
      env: {
        // Dónde vive la instalación del despliegue (la lee y escribe /api/setup).
        SETUP_KV: bindings.kv(),
        // Secreto: el asistente de /setup lo pide en el primer paso.
        // Se crea con `bunx cf workers secrets update SETUP_TOKEN` (en local, en .dev.vars).
        SETUP_TOKEN: bindings.secret(),
        // Solo con `vite dev` se permite reiniciar la instalación.
        DEV_MODE: bindings.text(ctx.mode === "development" ? "true" : "false"),
        ENVIRONMENT: bindings.text(staging ? "staging" : "production"),
        APP_VERSION: bindings.text(processEnv.APP_VERSION ?? "dev"),
        PUBLIC_URL: textIf(processEnv.CASA_LOTE_PUBLIC_URL ?? (domain ? `https://${domain}` : undefined)),
        SUPABASE_URL: textIf(processEnv.CASA_LOTE_SUPABASE_URL),
        SUPABASE_ANON_KEY: textIf(processEnv.CASA_LOTE_SUPABASE_ANON_KEY),
        MAIL_FROM: textIf(processEnv.CASA_LOTE_MAIL_FROM),
        CF_ANALYTICS_TOKEN: textIf(processEnv.CASA_LOTE_ANALYTICS_TOKEN),

        // Rate limiting de Cloudflare (por ubicación). Sin binding, cae al limitador en memoria.
        RL_SETUP: bindings.rateLimit({ namespace: staging ? "2101" : "1101", simple: { limit: 60, period: 60 } }),
        RL_PAYMENTS: bindings.rateLimit({ namespace: staging ? "2102" : "1102", simple: { limit: 20, period: 60 } }),
        RL_IMAGES: bindings.rateLimit({ namespace: staging ? "2103" : "1103", simple: { limit: 30, period: 60 } }),
        RL_EMAILS: bindings.rateLimit({ namespace: staging ? "2104" : "1104", simple: { limit: 120, period: 60 } }),
        RL_NEWSLETTER: bindings.rateLimit({ namespace: staging ? "2105" : "1105", simple: { limit: 10, period: 60 } }),

        // Secretos opcionales: se crean con `bunx cf workers secrets update NOMBRE`.
        SUPABASE_SERVICE_ROLE_KEY: withSecrets ? bindings.secret() : undefined,
        STRIPE_SECRET_KEY: features.has("payments") ? bindings.secret() : undefined,
        STRIPE_WEBHOOK_SECRET: features.has("payments") ? bindings.secret() : undefined,
        EMAIL_WEBHOOK_SECRET: features.has("emails") ? bindings.secret() : undefined,
        RESEND_API_KEY: features.has("emails") ? bindings.secret() : undefined,
        SENTRY_DSN: features.has("sentry") ? bindings.secret() : undefined,

        AI: features.has("ai") ? bindings.ai() : undefined,
        IMAGES: features.has("images") ? bindings.r2({ name: `casa-lote-images${suffix}` }) : undefined,
        EMAIL_QUEUE: features.has("queue") ? bindings.queue({ name: `casa-lote-emails${suffix}` }) : undefined,
      },
    },
  };
});
