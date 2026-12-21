import assert from "node:assert/strict";
import { beforeEach, describe, it } from "node:test";
import { backendChanged, defaultSetupConfig, type SetupConfig } from "@/domain/setup/setup-config";
import { createLocalSetupRepository } from "@/infrastructure/setup/local-setup-repository";
import { createRemoteSetupRepository } from "@/infrastructure/setup/remote-setup-repository";
import { SETUP_KEY as LOCAL_KEY } from "@/infrastructure/storage-keys";
import { handleRequest } from "../worker/index";
import { SETUP_KEY } from "../worker/setup-api";
import { fakeFetch, FakeKv, makeDeps, request } from "./helpers/worker-fakes";
import { installMemoryStorage, MemoryStorage } from "./helpers/memory-storage";
import type { Env } from "../worker/env";

const TOKEN = "token-de-instalacion-largo-123";
const USER_ID = "aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee";
const ADMIN_JWT = "jwt-de-admin";
const SUPABASE = "https://proyecto.supabase.co";
const ANON = "anon-key-publica-de-prueba-0123456789";

function installed(overrides: Partial<SetupConfig> = {}): SetupConfig {
  const config = defaultSetupConfig();
  config.brand.bankIban = "ES91 2100 0418 4502 0005 1332";
  config.brand.name = "Mi Tienda";
  config.completedAt = "2026-12-01T00:00:00.000Z";
  return { ...config, ...overrides };
}

function supabaseConfig(): SetupConfig {
  const config = installed();
  config.data = { mode: "supabase", url: SUPABASE, anonKey: ANON, seed: "ejemplo" };
  return config;
}

/** Supabase falso: reconoce un JWT de admin, otro de super admin y otro de cliente. */
function supabaseFake() {
  return fakeFetch((call) => {
    const token = (call.headers.authorization ?? "").replace(/^Bearer\s+/i, "");
    if (call.url === `${SUPABASE}/auth/v1/user`) {
      return ["jwt-de-admin", "jwt-de-super", "jwt-de-cliente"].includes(token) ? { body: { id: USER_ID } } : { status: 401, body: {} };
    }
    if (call.url.startsWith(`${SUPABASE}/rest/v1/profiles`)) {
      const role = token === "jwt-de-admin" ? "admin" : token === "jwt-de-super" ? "super_admin" : "customer";
      return { body: [{ role }] };
    }
    return undefined;
  });
}

function put(config: unknown, extra: { headers?: Record<string, string>; token?: string; confirm?: boolean } = {}) {
  return request("/api/setup/config", {
    method: "PUT",
    headers: extra.headers,
    body: { config, token: extra.token, confirmBackendChange: extra.confirm },
  });
}

function envWith(config: SetupConfig, overrides: Partial<Env> = {}): Env & { SETUP_KV: FakeKv } {
  const kv = new FakeKv();
  kv.data.set(SETUP_KEY, JSON.stringify(config));
  return { SETUP_KV: kv, SETUP_TOKEN: TOKEN, ...overrides } as Env & { SETUP_KV: FakeKv };
}

async function call(req: Request, env: Env, deps = makeDeps()) {
  const response = await handleRequest(req, env, deps);
  return { status: response.status, body: (await response.json()) as Record<string, unknown> };
}

describe("worker: PUT /api/setup/config (demo)", () => {
  it("con el token de instalación guarda marca, envío y pagos, y conserva la fecha de instalación", async () => {
    const env = envWith(installed());
    const next = installed();
    next.brand.name = "  Otro nombre ";
    next.shop.currency = "USD";
    next.payments.cashOnDeliveryEnabled = false;
    const { status, body } = await call(put(next, { token: TOKEN }), env);
    assert.equal(status, 200);
    const saved = JSON.parse(env.SETUP_KV.data.get(SETUP_KEY) ?? "null") as SetupConfig;
    assert.equal(saved.brand.name, "Otro nombre");
    assert.equal(saved.shop.currency, "USD");
    assert.equal(saved.completedAt, "2026-12-01T00:00:00.000Z");
    assert.equal((body.config as SetupConfig).brand.name, "Otro nombre");
  });

  it("rechaza sin token o con un token malo, y no toca nada", async () => {
    const env = envWith(installed());
    const before = env.SETUP_KV.data.get(SETUP_KEY);
    assert.equal((await call(put(installed()), env)).status, 401);
    assert.equal((await call(put(installed(), { token: "no-es" }), env)).status, 401);
    assert.equal(env.SETUP_KV.data.get(SETUP_KEY), before);
  });

  it("limita los intentos de token", async () => {
    const env = envWith(installed());
    const deps = makeDeps();
    const statuses: number[] = [];
    for (let i = 0; i < 7; i += 1) statuses.push((await call(put(installed(), { token: `malo-${i}` }), env, deps)).status);
    assert.equal(statuses.at(-1), 429);
  });

  it("valida la configuración y exige que la tienda esté instalada", async () => {
    const env = envWith(installed());
    const bad = installed();
    bad.brand.bankIban = "ES00 0000 0000 0000 0000 0001";
    assert.equal((await call(put(bad, { token: TOKEN }), env)).status, 400);
    assert.equal((await call(put("rota", { token: TOKEN }), env)).status, 400);
    const empty = { SETUP_KV: new FakeKv(), SETUP_TOKEN: TOKEN } as Env;
    const missing = await call(put(installed(), { token: TOKEN }), empty);
    assert.equal(missing.status, 409);
    assert.equal(missing.body.code, "not_installed");
  });

  it("solo acepta PUT y mismo origen", async () => {
    const env = envWith(installed());
    assert.equal((await call(request("/api/setup/config", { method: "POST", body: { token: TOKEN } }), env)).status, 405);
    const cross = request("/api/setup/config", { method: "PUT", headers: { origin: "https://malo.example" }, body: { config: installed(), token: TOKEN } });
    assert.equal((await call(cross, env)).status, 403);
  });
});

describe("worker: PUT /api/setup/config (Supabase)", () => {
  it("exige un JWT de admin de Supabase; el token de instalación no vale", async () => {
    const env = envWith(supabaseConfig());
    const { fetch } = supabaseFake();
    const deps = makeDeps({ fetch });
    assert.equal((await call(put(supabaseConfig(), { token: TOKEN }), env, deps)).status, 401);
    assert.equal((await call(put(supabaseConfig(), { headers: { authorization: "Bearer jwt-de-cliente" } }), env, deps)).status, 401);
    assert.equal((await call(put(supabaseConfig(), { headers: { authorization: "Bearer cualquiera" } }), env, deps)).status, 401);
  });

  it("acepta admin y super admin", async () => {
    const env = envWith(supabaseConfig());
    const { fetch, calls } = supabaseFake();
    const deps = makeDeps({ fetch });
    for (const jwt of [ADMIN_JWT, "jwt-de-super"]) {
      const next = supabaseConfig();
      next.brand.name = `Tienda ${jwt}`;
      const res = await call(put(next, { headers: { authorization: `Bearer ${jwt}` } }), env, deps);
      assert.equal(res.status, 200);
    }
    assert.ok(calls.some((entry) => entry.url.startsWith(`${SUPABASE}/rest/v1/profiles`)));
    assert.equal((JSON.parse(env.SETUP_KV.data.get(SETUP_KEY) ?? "null") as SetupConfig).brand.name, "Tienda jwt-de-super");
  });

  it("cambiar el backend necesita confirmación explícita", async () => {
    const env = envWith(supabaseConfig());
    const { fetch } = supabaseFake();
    const deps = makeDeps({ fetch });
    const auth = { authorization: `Bearer ${ADMIN_JWT}` };

    const toDemo = installed();
    const denied = await call(put(toDemo, { headers: auth }), env, deps);
    assert.equal(denied.status, 409);
    assert.equal(denied.body.code, "backend_change_requires_confirmation");
    assert.equal((JSON.parse(env.SETUP_KV.data.get(SETUP_KEY) ?? "null") as SetupConfig).data.mode, "supabase");

    const otherUrl = supabaseConfig();
    otherUrl.data.url = "https://otro.supabase.co";
    assert.equal((await call(put(otherUrl, { headers: auth }), env, deps)).status, 409);
    const otherKey = supabaseConfig();
    otherKey.data.anonKey = "otra-clave-anon-de-prueba-9876543210";
    assert.equal((await call(put(otherKey, { headers: auth }), env, deps)).status, 409);

    const confirmed = await call(put(otherUrl, { headers: auth, confirm: true }), env, deps);
    assert.equal(confirmed.status, 200);
    assert.equal((JSON.parse(env.SETUP_KV.data.get(SETUP_KEY) ?? "null") as SetupConfig).data.url, "https://otro.supabase.co");
  });

  it("aunque se confirme, el nuevo backend tiene que ser válido", async () => {
    const env = envWith(supabaseConfig());
    const { fetch } = supabaseFake();
    const bad = supabaseConfig();
    bad.data.url = "http://inseguro.example";
    const res = await call(put(bad, { headers: { authorization: `Bearer ${ADMIN_JWT}` }, confirm: true }), env, makeDeps({ fetch }));
    assert.equal(res.status, 400);
  });

  it("si Supabase no responde, no deja pasar", async () => {
    const env = envWith(supabaseConfig());
    const failing = (async () => {
      throw new Error("sin red");
    }) as unknown as typeof fetch;
    const res = await call(put(supabaseConfig(), { headers: { authorization: `Bearer ${ADMIN_JWT}` } }), env, makeDeps({ fetch: failing }));
    assert.equal(res.status, 401);
  });

  it("detecta cambios de backend en el dominio", () => {
    assert.equal(backendChanged(supabaseConfig(), supabaseConfig()), false);
    assert.equal(backendChanged(installed(), supabaseConfig()), true);
  });
});

describe("cliente: actualizar la configuración instalada", () => {
  beforeEach(() => {
    installMemoryStorage(new MemoryStorage());
  });

  it("el repositorio local guarda cambios, conserva la fecha y exige confirmar el cambio de backend", async () => {
    const repo = createLocalSetupRepository();
    const first = await repo.install({ ...installed(), completedAt: null }, "");
    const next = { ...first, brand: { ...first.brand, name: "Nuevo nombre" } };
    const saved = await repo.update(next, {});
    assert.equal(saved.brand.name, "Nuevo nombre");
    assert.equal(saved.completedAt, first.completedAt);
    assert.equal((JSON.parse(localStorage.getItem(LOCAL_KEY) ?? "{}") as SetupConfig).brand.name, "Nuevo nombre");

    const other = supabaseConfig();
    await assert.rejects(() => repo.update(other, {}), /confirmación/);
    assert.equal((await repo.update(other, { confirmBackendChange: true })).data.mode, "supabase");
    await assert.rejects(() => repo.update({ ...saved, brand: { ...saved.brand, name: "" } }, {}), /nombre/);
  });

  it("el repositorio local no actualiza si no hay instalación", async () => {
    await assert.rejects(() => createLocalSetupRepository().update(installed(), {}), /instalada/);
  });

  it("el repositorio remoto envía PUT con el JWT, el token y la confirmación", async () => {
    const seen: Array<{ url: string; method: string; headers: Record<string, string>; body: string }> = [];
    const fake = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const headers: Record<string, string> = {};
      new Headers(init?.headers).forEach((value, key) => {
        headers[key] = value;
      });
      seen.push({ url: String(input), method: init?.method ?? "GET", headers, body: String(init?.body ?? "") });
      return new Response(JSON.stringify({ ok: true, config: installed() }), { status: 200, headers: { "content-type": "application/json" } });
    }) as typeof fetch;
    const repo = createRemoteSetupRepository({ source: "server", installed: true, ready: true, requiresToken: true, config: installed() }, fake);
    const saved = await repo.update(installed(), { jwt: "mi-jwt", token: "t", confirmBackendChange: true });
    assert.equal(saved.brand.name, "Mi Tienda");
    assert.equal(seen[0]?.url, "/api/setup/config");
    assert.equal(seen[0]?.method, "PUT");
    assert.equal(seen[0]?.headers.authorization, "Bearer mi-jwt");
    const body = JSON.parse(seen[0]?.body ?? "{}") as { token: string; confirmBackendChange: boolean };
    assert.equal(body.token, "t");
    assert.equal(body.confirmBackendChange, true);
  });

  it("el repositorio remoto traduce los errores del servidor", async () => {
    const reject = (async () =>
      new Response(JSON.stringify({ error: "Solo un administrador con sesión puede cambiar la configuración." }), {
        status: 401,
        headers: { "content-type": "application/json" },
      })) as unknown as typeof fetch;
    const repo = createRemoteSetupRepository({ source: "server", installed: true, ready: true, requiresToken: true, config: installed() }, reject);
    await assert.rejects(() => repo.update(installed(), {}), /administrador/);
    const offline = (async () => {
      throw new Error("x");
    }) as unknown as typeof fetch;
    await assert.rejects(() => createRemoteSetupRepository({ source: "server", installed: true, ready: true, requiresToken: false, config: null }, offline).update(installed(), {}), /servidor/);
  });
});
