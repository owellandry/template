import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { testSupabaseConnection } from "@/infrastructure/supabase/connection-test";

const URL_OK = "https://abcd.supabase.co";
const KEY = "k".repeat(40);

type Reply = { status: number; body?: unknown };

/** Un PostgREST falso: cada ruta responde lo que se le indique. */
function fakeFetch(handler: (path: string) => Reply | "network"): typeof fetch {
  return async (input) => {
    const path = String(input).replace(`${URL_OK}/rest/v1/`, "");
    const reply = handler(path);
    if (reply === "network") throw new TypeError("fetch failed");
    return new Response(JSON.stringify(reply.body ?? []), {
      status: reply.status,
      headers: { "content-type": "application/json" },
    });
  };
}

const missingTable: Reply = {
  status: 404,
  body: { code: "PGRST205", message: "Could not find the table 'public.x' in the schema cache" },
};
const missingFn: Reply = { status: 404, body: { code: "PGRST202", message: "Could not find the function" } };

describe("probar conexión con Supabase", () => {
  it("todo correcto: tablas, RLS y funciones", async () => {
    const report = await testSupabaseConnection(
      URL_OK,
      KEY,
      fakeFetch((path) => {
        if (path.startsWith("rpc/place_order")) return { status: 400, body: { code: "P0001", message: "La cesta está vacía." } };
        if (path.startsWith("rpc/lookup_order")) return { status: 200, body: null };
        if (path.startsWith("rpc/claim_first_admin")) return { status: 401, body: { code: "42501", message: "permission denied for function" } };
        if (path.startsWith("orders") || path.startsWith("profiles")) {
          return { status: 401, body: { code: "42501", message: "permission denied for table" } };
        }
        return { status: 200 };
      }),
    );
    assert.equal(report.ok, true, report.message);
    assert.equal(report.schemaMissing, false);
    assert.ok(report.checks.every((check) => check.ok));
    assert.ok(report.checks.some((check) => check.id === "rpc:lookup_order"));
  });

  it("sin esquema: explica que hay que ejecutar schema.sql", async () => {
    const report = await testSupabaseConnection(
      URL_OK,
      KEY,
      fakeFetch((path) => (path.startsWith("rpc/") ? missingFn : missingTable)),
    );
    assert.equal(report.ok, false);
    assert.equal(report.schemaMissing, true);
    assert.match(report.message, /supabase\/schema\.sql/);
    assert.ok(report.checks.some((check) => check.id === "table:orders" && !check.ok));
  });

  it("detecta que falta solo una función", async () => {
    const report = await testSupabaseConnection(
      URL_OK,
      KEY,
      fakeFetch((path) => {
        if (path.startsWith("rpc/claim_first_admin")) return missingFn;
        if (path.startsWith("rpc/")) return { status: 400, body: { code: "P0001", message: "x" } };
        return { status: 200 };
      }),
    );
    assert.equal(report.ok, false);
    assert.match(report.message, /claim_first_admin/);
    assert.equal(report.checks.filter((check) => !check.ok).length, 1);
  });

  it("clave rechazada", async () => {
    const report = await testSupabaseConnection(
      URL_OK,
      KEY,
      fakeFetch(() => ({ status: 401, body: { message: "Invalid API key" } })),
    );
    assert.equal(report.ok, false);
    assert.equal(report.schemaMissing, false);
    assert.match(report.message, /clave/);
  });

  it("URL inalcanzable", async () => {
    const report = await testSupabaseConnection(URL_OK, KEY, fakeFetch(() => "network"));
    assert.equal(report.ok, false);
    assert.match(report.message, /No pude llegar/);
  });

  it("URL o clave mal formadas ni siquiera llaman a la red", async () => {
    let calls = 0;
    const spy: typeof fetch = async () => {
      calls += 1;
      return new Response("{}");
    };
    assert.match((await testSupabaseConnection("http://x.supabase.co", KEY, spy)).message, /URL/);
    assert.match((await testSupabaseConnection("no-url", KEY, spy)).message, /URL/);
    assert.match((await testSupabaseConnection(URL_OK, "corta", spy)).message, /clave/);
    assert.equal(calls, 0);
  });
});
