import type { Env } from "./env";
import { loadInstalled } from "./setup-api";

export type SupabaseTarget = { url: string; anonKey: string };

/** Conexión a Supabase: variables del Worker primero y, si faltan, la instalación guardada en KV. */
export async function resolveSupabase(env: Env): Promise<SupabaseTarget | null> {
  if (env.SUPABASE_URL && env.SUPABASE_ANON_KEY) {
    return { url: env.SUPABASE_URL.replace(/\/+$/, ""), anonKey: env.SUPABASE_ANON_KEY };
  }
  if (!env.SETUP_KV) return null;
  const installed = await loadInstalled(env.SETUP_KV).catch(() => null);
  if (!installed || installed.data.mode !== "supabase" || !installed.data.url || !installed.data.anonKey) return null;
  return {
    url: (env.SUPABASE_URL || installed.data.url).replace(/\/+$/, ""),
    anonKey: env.SUPABASE_ANON_KEY || installed.data.anonKey,
  };
}

export class SupabaseError extends Error {
  constructor(
    readonly status: number,
    message: string,
    /** Mensaje del error de Postgres (p. ej. `amount_mismatch` de una RPC), si PostgREST lo devolvió. */
    readonly detail = "",
  ) {
    super(message);
    this.name = "SupabaseError";
  }
}

/** Cliente mínimo de la API REST de Supabase (PostgREST), con fetch inyectable. */
export type SupabaseRest = {
  select<T>(table: string, query: string): Promise<T[]>;
  patch<T>(table: string, query: string, values: Record<string, unknown>): Promise<T[]>;
  rpc<T>(name: string, args?: Record<string, unknown>): Promise<T>;
};

export function createSupabaseRest(target: SupabaseTarget, apiKey: string, fetchFn: typeof fetch): SupabaseRest {
  async function call<T>(path: string, init: RequestInit): Promise<T> {
    const response = await fetchFn(`${target.url}/rest/v1/${path}`, {
      ...init,
      headers: {
        apikey: apiKey,
        authorization: `Bearer ${apiKey}`,
        "content-type": "application/json",
        ...(init.headers ?? {}),
      },
    });
    const text = await response.text();
    if (!response.ok) {
      let detail = "";
      try {
        const parsed = JSON.parse(text) as { message?: unknown };
        if (typeof parsed.message === "string") detail = parsed.message;
      } catch {
        // cuerpo que no es JSON: sin detalle
      }
      throw new SupabaseError(response.status, `Supabase respondió ${response.status}`, detail);
    }
    return (text ? JSON.parse(text) : null) as T;
  }
  return {
    select: (table, query) => call(`${table}?${query}`, { method: "GET" }),
    patch: (table, query, values) =>
      call(`${table}?${query}`, { method: "PATCH", headers: { prefer: "return=representation" }, body: JSON.stringify(values) }),
    rpc: (name, args = {}) => call(`rpc/${name}`, { method: "POST", body: JSON.stringify(args) }),
  };
}

/** Cliente con la service role (solo en el Worker). Null si falta el secreto o la conexión. */
export async function serviceClient(env: Env, fetchFn: typeof fetch): Promise<SupabaseRest | null> {
  if (!env.SUPABASE_SERVICE_ROLE_KEY) return null;
  const target = await resolveSupabase(env);
  return target ? createSupabaseRest(target, env.SUPABASE_SERVICE_ROLE_KEY, fetchFn) : null;
}

/** Cliente anónimo (clave pública): solo ve lo que las políticas RLS permiten. */
export async function anonClient(env: Env, fetchFn: typeof fetch): Promise<SupabaseRest | null> {
  const target = await resolveSupabase(env);
  return target ? createSupabaseRest(target, target.anonKey, fetchFn) : null;
}
