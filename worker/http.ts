/** Respuestas JSON uniformes: éxito = el cuerpo tal cual; error = `{ error, code? }`. */
export function json(body: unknown, status = 200, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...headers },
  });
}

export function fail(status: number, error: string, headers: Record<string, string> = {}, code?: string): Response {
  return json(code ? { error, code } : { error }, status, headers);
}

export function tooMany(retryAfterSeconds: number): Response {
  return fail(429, "Demasiados intentos. Espera un momento y vuelve a probar.", {
    "retry-after": String(retryAfterSeconds),
  });
}

export function clientKey(request: Request): string {
  return request.headers.get("cf-connecting-ip")?.trim() || "desconocida";
}

export const MAX_JSON_BYTES = 16 * 1024;

export async function readJsonBody(
  request: Request,
  maxBytes = MAX_JSON_BYTES,
): Promise<{ ok: true; body: Record<string, unknown> } | { ok: false; response: Response }> {
  if (!(request.headers.get("content-type") ?? "").toLowerCase().includes("application/json")) {
    return { ok: false, response: fail(415, "La petición tiene que ser JSON.") };
  }
  const declared = Number(request.headers.get("content-length") ?? "0");
  if (declared > maxBytes) return { ok: false, response: fail(413, "La petición es demasiado grande.") };
  const text = await request.text();
  if (text.length > maxBytes) return { ok: false, response: fail(413, "La petición es demasiado grande.") };
  try {
    const parsed = JSON.parse(text) as unknown;
    if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
      return { ok: false, response: fail(400, "El cuerpo tiene que ser un objeto JSON.") };
    }
    return { ok: true, body: parsed as Record<string, unknown> };
  } catch {
    return { ok: false, response: fail(400, "El cuerpo no es JSON válido.") };
  }
}

export function sameOrigin(request: Request): boolean {
  const origin = request.headers.get("origin");
  if (!origin) return true;
  try {
    return new URL(origin).host === new URL(request.url).host;
  } catch {
    return false;
  }
}
