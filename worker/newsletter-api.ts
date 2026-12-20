import {
  newsletterOutcomePath,
  newsletterProblem,
  normalizeEmail,
  NEWSLETTER_CONFIRM_PATH,
  NEWSLETTER_UNSUBSCRIBE_PATH,
  type NewsletterApiError,
  type NewsletterOutcome,
  type NewsletterSubscribeResult,
} from "../src/domain/newsletter/newsletter";
import { renderNewsletterConfirmEmail } from "./email-templates";
import { loadBrand } from "./emails-api";
import { json, readJsonBody, sameOrigin } from "./http";
import { mailerFor } from "./mailer";
import type { RouteContext } from "./router";
import { serviceClient } from "./supabase";

const TOKEN = /^[a-f0-9]{32,64}$/i;
/** Un mismo correo no recibe otro mensaje de confirmación antes de 10 minutos. */
const RESEND_TTL_SECONDS = 600;

function apiError(status: number, error: NewsletterApiError["error"], message: string): Response {
  const body: NewsletterApiError = { error, message };
  return json(body, status);
}

const baseUrl = (ctx: RouteContext) => (ctx.env.PUBLIC_URL || ctx.url.origin).replace(/\/+$/, "");

function redirectTo(ctx: RouteContext, outcome: NewsletterOutcome): Response {
  return new Response(null, { status: 302, headers: { location: `${baseUrl(ctx)}${newsletterOutcomePath(outcome)}`, "cache-control": "no-store" } });
}

/** POST /api/newsletter/subscribe: crea el alta pendiente y envía el correo de confirmación. */
export async function newsletterSubscribe(ctx: RouteContext): Promise<Response> {
  const { env, request } = ctx;
  if (!env.SUPABASE_SERVICE_ROLE_KEY) {
    return apiError(503, "newsletter_disabled", "El boletín no está disponible ahora mismo.");
  }
  if (!sameOrigin(request)) return apiError(403, "invalid_request", "Origen no permitido.");
  const parsed = await readJsonBody(request);
  if (!parsed.ok) return apiError(parsed.response.status, "invalid_request", "La petición no es válida.");
  const input = { email: String(parsed.body.email ?? ""), consent: parsed.body.consent === true };
  const problem = newsletterProblem(input);
  if (problem) return apiError(400, "invalid_request", problem);

  const db = await serviceClient(env, ctx.fetchFn);
  if (!db) return apiError(503, "newsletter_disabled", "El boletín no está disponible ahora mismo.");
  const email = normalizeEmail(input.email);

  const sentKey = `newsletter:sent:${email}`;
  const recentlySent = env.SETUP_KV ? await env.SETUP_KV.get(sentKey) : null;
  const result = await db.rpc<{ status: "pending" | "confirmed"; token: string }>("newsletter_subscribe", { p_email: email });

  // Misma respuesta si ya estaba confirmado o si se reenvía: no se revela quién está en la lista.
  if (result.status === "pending" && !recentlySent) {
    const base = baseUrl(ctx);
    const brand = await loadBrand(env, ctx.url.origin);
    const rendered = renderNewsletterConfirmEmail(
      brand,
      `${base}${NEWSLETTER_CONFIRM_PATH}?token=${result.token}`,
      `${base}${NEWSLETTER_UNSUBSCRIBE_PATH}?token=${result.token}`,
    );
    try {
      await mailerFor(env, ctx.fetchFn, ctx.deps.logSink).send({ to: email, ...rendered });
    } catch {
      ctx.log.log("error", "newsletter_email_failed");
      return apiError(502, "provider_error", "No hemos podido enviar el correo de confirmación. Inténtalo en un rato.");
    }
    if (env.SETUP_KV) await env.SETUP_KV.put(sentKey, "1", { expirationTtl: RESEND_TTL_SECONDS });
  }
  const body: NewsletterSubscribeResult = { status: "pending" };
  return json(body, 202);
}

async function viaToken(ctx: RouteContext, rpc: string, ok: NewsletterOutcome): Promise<Response> {
  const token = ctx.url.searchParams.get("token") ?? "";
  if (!TOKEN.test(token)) return redirectTo(ctx, "error");
  const db = await serviceClient(ctx.env, ctx.fetchFn);
  if (!db) return redirectTo(ctx, "error");
  try {
    return redirectTo(ctx, (await db.rpc<boolean>(rpc, { p_token: token })) ? ok : "error");
  } catch {
    ctx.log.log("error", "newsletter_token_failed", { rpc });
    return redirectTo(ctx, "error");
  }
}

/** GET /api/newsletter/confirm?token=: confirma y redirige a /boletin/confirmado. */
export const newsletterConfirm = (ctx: RouteContext) => viaToken(ctx, "newsletter_confirm", "confirmado");

/** GET /api/newsletter/unsubscribe?token=: da de baja y redirige a /boletin/baja. */
export const newsletterUnsubscribe = (ctx: RouteContext) => viaToken(ctx, "newsletter_unsubscribe", "baja");
