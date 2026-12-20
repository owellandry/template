import type { Env } from "./env";
import { json } from "./http";
import type { RouteContext } from "./router";
import { resolveSupabase } from "./supabase";

type Check = "ok" | "error" | "off";

export const HEALTH_PROBE_KEY = "casa-lote:health";

export async function runChecks(env: Env, fetchFn: typeof fetch): Promise<{ kv: Check; supabase: Check }> {
  let kv: Check = "off";
  if (env.SETUP_KV) {
    try {
      await env.SETUP_KV.get(HEALTH_PROBE_KEY);
      kv = "ok";
    } catch {
      kv = "error";
    }
  }
  let supabase: Check = "off";
  try {
    const target = await resolveSupabase(env);
    if (target) {
      const response = await fetchFn(`${target.url}/auth/v1/health`, { headers: { apikey: target.anonKey } });
      supabase = response.ok ? "ok" : "error";
    }
  } catch {
    supabase = "error";
  }
  return { kv, supabase };
}

/** GET /api/health: versión, entorno, comprobaciones y qué funciones están activas. 503 si algo configurado falla. */
export async function healthEndpoint(ctx: RouteContext): Promise<Response> {
  const { env } = ctx;
  const checks = await runChecks(env, ctx.fetchFn);
  const ok = checks.kv !== "error" && checks.supabase !== "error";
  return json(
    {
      ok,
      service: "casa-lote",
      version: env.APP_VERSION ?? "dev",
      environment: env.ENVIRONMENT ?? "production",
      time: ctx.deps.now().toISOString(),
      checks,
      features: {
        payments: Boolean(env.STRIPE_SECRET_KEY && env.STRIPE_WEBHOOK_SECRET && env.SUPABASE_SERVICE_ROLE_KEY),
        emails: Boolean(env.EMAIL_WEBHOOK_SECRET && env.SUPABASE_SERVICE_ROLE_KEY),
        emailProvider: env.RESEND_API_KEY && env.MAIL_FROM ? "resend" : "consola",
        images: Boolean(env.IMAGES),
        errorReporting: Boolean(env.SENTRY_DSN),
        analytics: Boolean(env.CF_ANALYTICS_TOKEN),
      },
    },
    ok ? 200 : 503,
  );
}
