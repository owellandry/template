import type { ConnectionCheck, ConnectionReport } from "@/application/ports/connection-tester";

type Fetch = typeof fetch;

export const REQUIRED_TABLES = [
  "products",
  "suppliers",
  "orders",
  "order_items",
  "profiles",
  "shop_settings",
] as const;

type RpcProbe = { name: string; label: string; body: Record<string, unknown>; needsLogin?: boolean };

/** Llamadas inofensivas: con un cuerpo inválido, `place_order` falla sin crear nada. */
export const REQUIRED_RPCS: RpcProbe[] = [
  { name: "place_order", label: "Función place_order", body: { payload: {} } },
  {
    name: "lookup_order",
    label: "Función lookup_order",
    body: { p_number: "CL-0000-0000", p_email: "prueba@example.invalid" },
  },
  { name: "claim_first_admin", label: "Función claim_first_admin", body: {}, needsLogin: true },
];

type Outcome = "ok" | "missing" | "bad-key" | "other";

type PostgrestBody = { code?: string; message?: string };

async function readBody(response: Response): Promise<PostgrestBody> {
  try {
    const body: unknown = await response.json();
    if (typeof body === "object" && body !== null && !Array.isArray(body)) return body as PostgrestBody;
  } catch {
    // Sin cuerpo JSON.
  }
  return {};
}

function classify(response: Response, body: PostgrestBody): Outcome {
  const code = body.code ?? "";
  const message = body.message ?? "";
  if (code === "PGRST205" || code === "PGRST202" || response.status === 404) return "missing";
  if (/relation .* does not exist|could not find the (table|function)/i.test(message)) return "missing";
  // 42501 = «permiso denegado»: existe, pero protegida por RLS o por permisos. Es lo esperado.
  if (code === "42501") return "ok";
  if (response.status === 401 || response.status === 403 || /invalid api key|jwt/i.test(message)) {
    return "bad-key";
  }
  if (response.ok) return "ok";
  // Un error de la propia función (por ejemplo «La cesta está vacía») prueba que existe.
  if (response.status === 400) return "ok";
  return "other";
}

function fail(message: string, checks: ConnectionCheck[], schemaMissing = false): ConnectionReport {
  return { ok: false, message, schemaMissing, checks };
}

/**
 * Comprueba la URL y la clave anon de Supabase, y que existan las tablas y las
 * funciones que usa la tienda. Usa `fetch` directo a PostgREST: no hace falta
 * cargar el cliente de Supabase en el asistente.
 */
export async function testSupabaseConnection(
  url: string,
  anonKey: string,
  fetchImpl: Fetch = fetch,
): Promise<ConnectionReport> {
  const base = url.trim().replace(/\/+$/, "");
  const key = anonKey.trim();
  const checks: ConnectionCheck[] = [];

  try {
    if (new URL(base).protocol !== "https:") throw new Error("no https");
  } catch {
    return fail("La URL no es válida. Tiene que ser algo como https://xxxx.supabase.co", checks);
  }
  if (key.length < 20) return fail("Falta la clave anon del proyecto.", checks);

  const headers = { apikey: key, authorization: `Bearer ${key}`, accept: "application/json" };

  async function probe(path: string, init?: RequestInit): Promise<{ outcome: Outcome; network: boolean }> {
    try {
      const response = await fetchImpl(`${base}/rest/v1/${path}`, {
        ...init,
        headers: { ...headers, ...(init?.headers ?? {}) },
      });
      return { outcome: classify(response, await readBody(response)), network: false };
    } catch {
      return { outcome: "other", network: true };
    }
  }

  // 1) Alcance y clave, con la primera tabla.
  const first = await probe("products?select=id&limit=1");
  if (first.network) {
    checks.push({ id: "reach", label: "Conexión con el proyecto", ok: false, detail: "No hubo respuesta." });
    return fail(
      "No pude llegar a esa URL. Comprueba que es la del proyecto (https://xxxx.supabase.co) y tu conexión.",
      checks,
    );
  }
  if (first.outcome === "bad-key") {
    checks.push({ id: "key", label: "Clave anon", ok: false, detail: "Supabase la rechaza." });
    return fail(
      "Supabase rechazó la clave. Cópiala de Project Settings → API (la «anon public», no la service_role).",
      checks,
    );
  }
  checks.push({ id: "reach", label: "Conexión con el proyecto", ok: true, detail: "Responde." });
  checks.push({ id: "key", label: "Clave anon", ok: true, detail: "Aceptada." });

  // 2) El resto de tablas y funciones, en paralelo.
  const tableResults = await Promise.all(
    REQUIRED_TABLES.map(async (table) => ({
      table,
      result: table === "products" ? first : await probe(`${table}?select=*&limit=1`),
    })),
  );
  const rpcResults = await Promise.all(
    REQUIRED_RPCS.map(async (rpc) => ({
      rpc,
      result: await probe(`rpc/${rpc.name}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(rpc.body),
      }),
    })),
  );

  for (const { table, result } of tableResults) {
    const ok = result.outcome === "ok";
    checks.push({
      id: `table:${table}`,
      label: `Tabla ${table}`,
      ok,
      detail: ok ? "Existe." : result.outcome === "missing" ? "No existe." : "No pude comprobarla.",
    });
  }
  for (const { rpc, result } of rpcResults) {
    const ok = result.outcome === "ok";
    checks.push({
      id: `rpc:${rpc.name}`,
      label: rpc.label,
      ok,
      detail: ok ? "Existe." : result.outcome === "missing" ? "No existe." : "No pude comprobarla.",
    });
  }

  const missing = checks.filter((check) => !check.ok);
  if (missing.length === 0) {
    return {
      ok: true,
      message: "Conexión correcta: el proyecto responde y tiene las tablas y funciones de la tienda.",
      schemaMissing: false,
      checks,
    };
  }
  return fail(
    `Conecté con tu proyecto, pero falta el esquema (${missing.map((check) => check.label).join(", ")}). ` +
      "Abre el SQL Editor de Supabase, ejecuta supabase/schema.sql y vuelve a probar.",
    checks,
    true,
  );
}
