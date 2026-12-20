import { fail, json, sameOrigin } from "./http";
import { imageKey, isImageKey, MAX_IMAGE_BYTES, validateImage } from "./images";
import type { RouteContext } from "./router";
import { resolveSupabase } from "./supabase";

/** Comprueba el JWT del usuario contra Supabase Auth y exige rol admin en `profiles`. */
export async function isAdminToken(ctx: RouteContext, token: string): Promise<boolean> {
  const target = await resolveSupabase(ctx.env);
  if (!target) return false;
  const headers = { apikey: target.anonKey, authorization: `Bearer ${token}` };
  const userResponse = await ctx.fetchFn(`${target.url}/auth/v1/user`, { headers });
  if (!userResponse.ok) return false;
  const user = (await userResponse.json()) as { id?: string };
  if (!user.id || !/^[0-9a-f-]{36}$/i.test(user.id)) return false;
  const profileResponse = await ctx.fetchFn(
    `${target.url}/rest/v1/profiles?select=role&id=eq.${user.id}&limit=1`,
    { headers },
  );
  if (!profileResponse.ok) return false;
  const rows = (await profileResponse.json()) as Array<{ role?: string }>;
  return rows[0]?.role === "admin";
}

/** POST /api/images: cuerpo = bytes de la imagen. Solo admin. Devuelve {key, url}. */
export async function uploadImage(ctx: RouteContext): Promise<Response> {
  const { env, request } = ctx;
  if (!env.IMAGES) return fail(503, "El almacenamiento de imágenes (R2) no está activado.", {}, "images_disabled");
  if (!sameOrigin(request)) return fail(403, "Origen no permitido.");

  const token = /^Bearer\s+(.+)$/i.exec(request.headers.get("authorization") ?? "")?.[1];
  if (!token || !(await isAdminToken(ctx, token))) return fail(401, "Solo el administrador puede subir imágenes.");

  const declared = Number(request.headers.get("content-length") ?? "0");
  if (declared > MAX_IMAGE_BYTES) return fail(413, "La imagen pesa más de 5 MB.");
  const bytes = new Uint8Array(await request.arrayBuffer());
  const check = validateImage(bytes);
  if (!check.ok) return fail(check.status, check.error);

  const key = await imageKey(bytes, check.type);
  await env.IMAGES.put(key, bytes, {
    httpMetadata: { contentType: check.type.mime, cacheControl: "public, max-age=31536000, immutable" },
  });
  ctx.log.log("info", "image_uploaded", { bytes: bytes.byteLength, type: check.type.mime });
  return json({ key, url: `/images/${key}` }, 201);
}

/** GET /images/*: sirve desde R2 con caché larga (la clave lleva el hash del contenido). */
export async function serveImage(ctx: RouteContext): Promise<Response> {
  const bucket = ctx.env.IMAGES;
  const key = ctx.params["*"] ?? "";
  if (!bucket || !isImageKey(key)) return fail(404, "No existe esa imagen.");
  const object = await bucket.get(key);
  if (!object?.body) return fail(404, "No existe esa imagen.");
  const headers: Record<string, string> = {
    "content-type": object.httpMetadata?.contentType ?? "application/octet-stream",
    "cache-control": "public, max-age=31536000, immutable",
  };
  if (object.httpEtag) headers.etag = object.httpEtag;
  if (ctx.request.headers.get("if-none-match") && ctx.request.headers.get("if-none-match") === object.httpEtag) {
    return new Response(null, { status: 304, headers });
  }
  return new Response(ctx.request.method === "HEAD" ? null : object.body, { headers });
}
