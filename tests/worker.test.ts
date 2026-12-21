import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { defaultSetupConfig, type SetupConfig } from "@/domain/setup/setup-config";
import { timingSafeEqual } from "../worker/crypto";
import type { Env, KvStore } from "../worker/env";
import { handleRequest } from "../worker/index";
import { createRateLimiter } from "../worker/rate-limit";
import { DOCUMENT_CSP, securityHeaders } from "../worker/security";
import type { AppDeps } from "../worker/router";
import { SETUP_KEY } from "../worker/setup-api";

const TOKEN = "token-de-instalacion-largo-123";

class FakeKv implements KvStore {
  readonly data = new Map<string, string>();
  async get(key: string): Promise<string | null> {
    return this.data.get(key) ?? null;
  }
  async put(key: string, value: string): Promise<void> {
    this.data.set(key, value);
  }
  async delete(key: string): Promise<void> {
    this.data.delete(key);
  }
}

function makeDeps(clock = { ms: Date.parse("2026-12-20T10:00:00.000Z") }): AppDeps & { clock: { ms: number } } {
  return {
    clock,
    now: () => new Date(clock.ms),
    requests: createRateLimiter({ limit: 60, windowMs: 60_000, now: () => clock.ms }),
    failures: createRateLimiter({ limit: 5, windowMs: 600_000, now: () => clock.ms }),
    logSink: () => {},
  };
}

function validConfig(): SetupConfig {
  const config = defaultSetupConfig();
  config.brand.bankIban = "ES91 2100 0418 4502 0005 1332";
  config.brand.name = "  Mi Tienda  ";
  return config;
}

function req(path: string, init: { method?: string; body?: unknown; headers?: Record<string, string> } = {}): Request {
  const headers: Record<string, string> = { "cf-connecting-ip": "1.2.3.4", ...(init.headers ?? {}) };
  const hasBody = init.body !== undefined;
  if (hasBody && !headers["content-type"]) headers["content-type"] = "application/json";
  return new Request(`https://tienda.example${path}`, {
    method: init.method ?? (hasBody ? "POST" : "GET"),
    headers,
    body: hasBody ? (typeof init.body === "string" ? init.body : JSON.stringify(init.body)) : undefined,
  });
}

async function call(request: Request, env: Env, deps = makeDeps()): Promise<{ status: number; body: Record<string, unknown>; headers: Headers }> {
  const response = await handleRequest(request, env, deps);
  const body = (await response.json()) as Record<string, unknown>;
  return { status: response.status, body, headers: response.headers };
}

function freshEnv(overrides: Partial<Env> = {}): Env & { SETUP_KV: FakeKv } {
  return { SETUP_KV: new FakeKv(), SETUP_TOKEN: TOKEN, ...overrides } as Env & { SETUP_KV: FakeKv };
}

describe("worker: estado de la instalación", () => {
  it("GET /api/setup sin instalar no trae configuración ni secretos", async () => {
    const env = freshEnv();
    const { status, body } = await call(req("/api/setup"), env);
    assert.equal(status, 200);
    assert.equal(body.installed, false);
    assert.equal(body.ready, true);
    assert.equal(body.requiresToken, true);
    assert.equal(body.config, null);
    assert.ok(!JSON.stringify(body).includes(TOKEN));
  });

  it("avisa si falta el KV o el secreto, sin lanzar", async () => {
    const noKv = await call(req("/api/setup"), { SETUP_TOKEN: TOKEN });
    assert.equal(noKv.body.ready, false);
    assert.match(String(noKv.body.message), /SETUP_KV/);

    const noToken = await call(req("/api/setup"), { SETUP_KV: new FakeKv() });
    assert.equal(noToken.body.ready, false);
    assert.match(String(noToken.body.message), /SETUP_TOKEN/);

    const dev = await call(req("/api/setup"), { SETUP_KV: new FakeKv(), DEV_MODE: "true" });
    assert.equal(dev.body.ready, true);
    assert.equal(dev.body.requiresToken, false);
  });

  it("no permite instalar en producción sin SETUP_TOKEN", async () => {
    const env: Env = { SETUP_KV: new FakeKv() };
    const { status, body } = await call(req("/api/setup", { body: { token: "", config: validConfig() } }), env);
    assert.equal(status, 503);
    assert.match(String(body.error), /SETUP_TOKEN/);
    assert.equal((env.SETUP_KV as FakeKv).data.size, 0);
  });
});

describe("worker: instalar", () => {
  it("instala con el token correcto, normaliza y sella la fecha en el servidor", async () => {
    const env = freshEnv();
    const config = { ...validConfig(), completedAt: "1999-01-01T00:00:00.000Z" };
    const { status, body } = await call(req("/api/setup", { body: { token: TOKEN, config } }), env);
    assert.equal(status, 201);
    const saved = body.config as SetupConfig;
    assert.equal(saved.completedAt, "2026-12-20T10:00:00.000Z");
    assert.equal(saved.brand.name, "Mi Tienda");

    const stored = JSON.parse(env.SETUP_KV.data.get(SETUP_KEY) ?? "null") as SetupConfig;
    assert.equal(stored.brand.name, "Mi Tienda");
    assert.ok(!JSON.stringify(stored).includes(TOKEN));

    const read = await call(req("/api/setup"), env);
    assert.equal(read.body.installed, true);
    assert.equal((read.body.config as SetupConfig).brand.name, "Mi Tienda");
  });

  it("una vez instalada responde 409 a cualquier otro intento", async () => {
    const env = freshEnv();
    const deps = makeDeps();
    assert.equal((await call(req("/api/setup", { body: { token: TOKEN, config: validConfig() } }), env, deps)).status, 201);
    const again = await call(req("/api/setup", { body: { token: TOKEN, config: validConfig() } }), env, deps);
    assert.equal(again.status, 409);
    const verify = await call(req("/api/setup/verify", { body: { token: TOKEN } }), env, deps);
    assert.equal(verify.status, 409);
    // La configuración original no se toca.
    const stored = JSON.parse(env.SETUP_KV.data.get(SETUP_KEY) ?? "null") as SetupConfig;
    assert.equal(stored.brand.name, "Mi Tienda");
  });

  it("rechaza un token incorrecto o ausente con 401 y no guarda nada", async () => {
    const env = freshEnv();
    for (const token of ["mal", "", undefined, 1234]) {
      const { status } = await call(req("/api/setup", { body: { token, config: validConfig() } }), env);
      assert.equal(status, 401);
    }
    assert.equal(env.SETUP_KV.data.size, 0);
  });

  it("verify comprueba el token sin instalar", async () => {
    const env = freshEnv();
    assert.equal((await call(req("/api/setup/verify", { body: { token: TOKEN } }), env)).status, 200);
    assert.equal((await call(req("/api/setup/verify", { body: { token: "mal" } }), env)).status, 401);
    assert.equal(env.SETUP_KV.data.size, 0);
  });

  it("en dev sin token configurado se puede instalar sin token", async () => {
    const env: Env = { SETUP_KV: new FakeKv(), DEV_MODE: "true" };
    const { status } = await call(req("/api/setup", { body: { config: validConfig() } }), env);
    assert.equal(status, 201);
  });

  it("valida la configuración en el servidor", async () => {
    const env = freshEnv();
    const bad = validConfig();
    bad.brand.bankIban = "ES00 0000 0000 0000 0000 0000";
    const iban = await call(req("/api/setup", { body: { token: TOKEN, config: bad } }), env);
    assert.equal(iban.status, 400);
    assert.match(String(iban.body.error), /IBAN/);

    const noPay = validConfig();
    noPay.payments = { transferEnabled: false, cashOnDeliveryEnabled: false };
    assert.equal((await call(req("/api/setup", { body: { token: TOKEN, config: noPay } }), env)).status, 400);

    assert.equal((await call(req("/api/setup", { body: { token: TOKEN, config: { version: 99 } } }), env)).status, 400);
    assert.equal((await call(req("/api/setup", { body: { token: TOKEN } }), env)).status, 400);
    assert.equal(env.SETUP_KV.data.size, 0);
  });

  it("rechaza cuerpos no JSON, demasiado grandes y orígenes ajenos", async () => {
    const env = freshEnv();
    const plain = await call(req("/api/setup", { body: "x", headers: { "content-type": "text/plain" } }), env);
    assert.equal(plain.status, 415);
    const broken = await call(req("/api/setup", { body: "{no" }), env);
    assert.equal(broken.status, 400);
    const huge = await call(req("/api/setup", { body: { token: TOKEN, padding: "x".repeat(20_000) } }), env);
    assert.equal(huge.status, 413);
    const foreign = await call(
      req("/api/setup", { body: { token: TOKEN, config: validConfig() }, headers: { origin: "https://malo.example" } }),
      env,
    );
    assert.equal(foreign.status, 403);
    assert.equal(env.SETUP_KV.data.size, 0);
  });

  it("responde 405 y 404 donde toca", async () => {
    const env = freshEnv();
    const put = await call(req("/api/setup", { method: "PUT", body: {} }), env);
    assert.equal(put.status, 405);
    assert.match(put.headers.get("allow") ?? "", /GET/);
    assert.equal((await call(req("/api/setup/verify"), env)).status, 405);
    assert.equal((await call(req("/api/setup/otra", { body: {} }), env)).status, 404);
    assert.equal((await call(req("/api/nada"), env)).status, 404);
  });
});

describe("worker: reinicio solo en dev", () => {
  it("en producción /reset devuelve 403 y no borra", async () => {
    const env = freshEnv({ DEV_MODE: "false" });
    await call(req("/api/setup", { body: { token: TOKEN, config: validConfig() } }), env);
    const reset = await call(req("/api/setup/reset", { body: {} }), env);
    assert.equal(reset.status, 403);
    assert.equal(env.SETUP_KV.data.size, 1);
  });

  it("en dev borra la instalación", async () => {
    const env = freshEnv({ DEV_MODE: "true" });
    await call(req("/api/setup", { body: { token: TOKEN, config: validConfig() } }), env);
    const reset = await call(req("/api/setup/reset", { body: {} }), env);
    assert.equal(reset.status, 200);
    assert.equal(env.SETUP_KV.data.size, 0);
  });
});

describe("worker: límite de intentos", () => {
  it("bloquea la IP tras 5 tokens fallidos, aunque luego acierte", async () => {
    const env = freshEnv();
    const deps = makeDeps();
    for (let attempt = 0; attempt < 5; attempt += 1) {
      assert.equal((await call(req("/api/setup/verify", { body: { token: `mal-${attempt}` } }), env, deps)).status, 401);
    }
    const blocked = await call(req("/api/setup/verify", { body: { token: TOKEN } }), env, deps);
    assert.equal(blocked.status, 429);
    assert.ok(Number(blocked.headers.get("retry-after")) > 0);

    // Otra IP no se ve afectada.
    const other = await call(req("/api/setup/verify", { body: { token: TOKEN }, headers: { "cf-connecting-ip": "9.9.9.9" } }), env, deps);
    assert.equal(other.status, 200);

    // Pasada la ventana, vuelve a funcionar.
    deps.clock.ms += 601_000;
    assert.equal((await call(req("/api/setup/verify", { body: { token: TOKEN } }), env, deps)).status, 200);
  });

  it("limita el ritmo general de peticiones de escritura por IP, pero no la lectura del estado", async () => {
    const env = freshEnv();
    const deps = makeDeps();
    for (let index = 0; index < 100; index += 1) {
      assert.equal((await call(req("/api/setup"), env, deps)).status, 200);
    }
    let last = 200;
    for (let index = 0; index < 61; index += 1) {
      last = (await call(req("/api/setup/verify", { body: { token: TOKEN } }), env, deps)).status;
    }
    assert.equal(last, 429);
  });

  it("el limitador cuenta por ventana y la libera", () => {
    let now = 0;
    const limiter = createRateLimiter({ limit: 2, windowMs: 1000, now: () => now });
    assert.equal(limiter.hit("a").allowed, true);
    assert.equal(limiter.hit("a").allowed, true);
    assert.equal(limiter.hit("a").allowed, false);
    assert.equal(limiter.hit("b").allowed, true);
    now = 1001;
    assert.equal(limiter.hit("a").allowed, true);
  });
});

describe("worker: seguridad", () => {
  it("todas las respuestas de la API llevan cabeceras de seguridad y CSP", async () => {
    const env = freshEnv();
    for (const path of ["/api/health", "/api/setup", "/api/nada"]) {
      const { headers } = await call(req(path), env);
      assert.match(headers.get("content-security-policy") ?? "", /default-src 'none'/);
      assert.equal(headers.get("x-content-type-options"), "nosniff");
      assert.equal(headers.get("x-frame-options"), "DENY");
      assert.ok(headers.get("referrer-policy"));
      assert.ok(headers.get("strict-transport-security"));
      assert.equal(headers.get("cache-control"), "no-store");
    }
  });

  it("la CSP del documento permite Supabase, fuentes, Stripe y analítica, y nada más de terceros", () => {
    assert.match(DOCUMENT_CSP, /connect-src 'self' https:\/\/\*\.supabase\.co wss:\/\/\*\.supabase\.co/);
    assert.match(DOCUMENT_CSP, /fonts\.googleapis\.com/);
    assert.match(DOCUMENT_CSP, /fonts\.gstatic\.com/);
    assert.match(
      DOCUMENT_CSP,
      /script-src 'self' https:\/\/js\.stripe\.com https:\/\/static\.cloudflareinsights\.com(;|$)/,
    );
    assert.match(DOCUMENT_CSP, /connect-src[^;]*https:\/\/api\.stripe\.com/);
    assert.match(DOCUMENT_CSP, /frame-src https:\/\/js\.stripe\.com https:\/\/checkout\.stripe\.com/);
    assert.doesNotMatch(DOCUMENT_CSP, /script-src[^;]*unsafe-inline/);
    assert.match(DOCUMENT_CSP, /frame-ancestors 'none'/);
    assert.doesNotMatch(DOCUMENT_CSP, /unsafe-eval/);
  });

  it("public/_headers repite las mismas cabeceras que el Worker", () => {
    const file = readFileSync(new URL("../public/_headers", import.meta.url), "utf8");
    for (const [name, value] of Object.entries(securityHeaders("document"))) {
      assert.ok(file.includes(`${name}: ${value}`), `Falta o difiere ${name} en public/_headers`);
    }
  });

  it("index.html solo pide fuentes de los orígenes que permite la CSP", () => {
    const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
    const origins = new Set([...html.matchAll(/https:\/\/[a-z.]+/g)].map((match) => match[0]));
    for (const origin of origins) {
      assert.ok(DOCUMENT_CSP.includes(origin), `La CSP no permite ${origin}`);
    }
  });

  it("compara el token en tiempo constante (resultado correcto)", async () => {
    assert.equal(await timingSafeEqual("abc", "abc"), true);
    assert.equal(await timingSafeEqual("abc", "abd"), false);
    assert.equal(await timingSafeEqual("abc", "abcd"), false);
    assert.equal(await timingSafeEqual("", ""), true);
  });
});
