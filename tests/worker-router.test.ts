import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { checkRate, createGroupLimiters } from "../worker/limits";
import { createLogger } from "../worker/logger";
import { createRouter, dispatch, type Route } from "../worker/router";
import { json } from "../worker/http";
import { makeDeps, request } from "./helpers/worker-fakes";

const routes: Route[] = [
  { method: "GET", path: "/api/ping", handler: () => json({ pong: true }) },
  { method: "GET", path: "/api/items/:id", handler: (ctx) => json({ id: ctx.params.id }) },
  { method: "GET", path: "/files/*", handler: (ctx) => json({ rest: ctx.params["*"] }) },
  { method: "POST", path: "/api/boom", handler: () => { throw new Error("secreto@ejemplo.com explotó"); } },
  { method: "POST", path: "/api/limited", handler: () => json({ ok: true }), limit: "payments" },
];
const router = createRouter(routes);

describe("worker: router", () => {
  it("resuelve rutas, parámetros y comodines", async () => {
    const deps = makeDeps();
    assert.deepEqual(await (await dispatch(router, request("/api/ping"), {}, deps)).json(), { pong: true });
    assert.deepEqual(await (await dispatch(router, request("/api/items/a%20b"), {}, deps)).json(), { id: "a b" });
    assert.deepEqual(await (await dispatch(router, request("/files/x/y.png"), {}, deps)).json(), { rest: "x/y.png" });
    assert.equal((await dispatch(router, request("/api/ping/"), {}, deps)).status, 200);
  });

  it("responde 404 y 405 con JSON uniforme", async () => {
    const deps = makeDeps();
    const missing = await dispatch(router, request("/nada"), {}, deps);
    assert.equal(missing.status, 404);
    assert.deepEqual(await missing.json(), { error: "No existe esa ruta." });
    const wrong = await dispatch(router, request("/api/ping", { method: "DELETE" }), {}, deps);
    assert.equal(wrong.status, 405);
    assert.equal(wrong.headers.get("allow"), "GET");
  });

  it("un error no controlado da 500 genérico, se registra sin el mensaje y llega al reporter", async () => {
    const captured: unknown[] = [];
    const deps = makeDeps({ reporter: { capture: async (error) => void captured.push(error) } });
    const response = await dispatch(router, request("/api/boom", { method: "POST" }), {}, deps);
    assert.equal(response.status, 500);
    assert.deepEqual(await response.json(), { error: "Error interno del servidor." });
    assert.equal(captured.length, 1);
  });

  it("escribe un JSON por línea con id, ruta, estado y duración", async () => {
    const deps = makeDeps();
    const response = await dispatch(router, request("/api/items/42"), {}, deps);
    assert.equal(response.headers.get("x-request-id"), "req-1");
    const line = JSON.parse(deps.logs.at(-1) as string) as Record<string, unknown>;
    assert.equal(line.event, "request");
    assert.equal(line.requestId, "req-1");
    assert.equal(line.route, "/api/items/:id");
    assert.equal(line.status, 200);
    assert.equal(typeof line.durationMs, "number");
    assert.ok(!deps.logs.join("\n").includes("1.2.3.4"), "no se registra la IP");
  });

  it("el logger hereda campos y emite JSON válido", () => {
    const lines: string[] = [];
    createLogger((line) => lines.push(line), { a: 1 }).child({ b: 2 }).log("warn", "x", { c: true });
    assert.deepEqual(JSON.parse(lines[0] as string), { level: "warn", event: "x", a: 1, b: 2, c: true });
  });
});

describe("worker: rate limit", () => {
  it("cae al limitador en memoria y devuelve 429 con retry-after", async () => {
    const deps = makeDeps();
    for (let index = 0; index < 20; index += 1) {
      assert.equal((await dispatch(router, request("/api/limited", { method: "POST" }), {}, deps)).status, 200);
    }
    const blocked = await dispatch(router, request("/api/limited", { method: "POST" }), {}, deps);
    assert.equal(blocked.status, 429);
    assert.ok(Number(blocked.headers.get("retry-after")) >= 1);
    deps.clock.ms += 61_000;
    assert.equal((await dispatch(router, request("/api/limited", { method: "POST" }), {}, deps)).status, 200);
  });

  it("usa el binding de Cloudflare si existe", async () => {
    const seen: string[] = [];
    const env = { RL_PAYMENTS: { limit: async ({ key }: { key: string }) => { seen.push(key); return { success: false }; } } };
    const result = await checkRate("payments", env, createGroupLimiters(), "9.9.9.9");
    assert.equal(result.allowed, false);
    assert.deepEqual(seen, ["payments:9.9.9.9"]);
  });

  it("si el binding falla, usa memoria", async () => {
    const env = { RL_IMAGES: { limit: async () => { throw new Error("caído"); } } };
    assert.equal((await checkRate("images", env, createGroupLimiters(), "x")).allowed, true);
  });

  it("setup sin binding no cuenta aquí (lo cuenta handleSetup)", async () => {
    const limiters = createGroupLimiters();
    for (let index = 0; index < 100; index += 1) assert.equal((await checkRate("setup", {}, limiters, "x")).allowed, true);
  });
});
