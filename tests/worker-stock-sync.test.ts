import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { CRON_STOCK, handleScheduled } from "../worker/cron";
import type { Env } from "../worker/env";
import { downloadFeed, runStockSync } from "../worker/stock-sync";
import { CLOCK_START } from "./helpers/worker-fakes";

const env: Env = {
  SUPABASE_URL: "https://abc.supabase.co",
  SUPABASE_ANON_KEY: "anon",
  SUPABASE_SERVICE_ROLE_KEY: "service",
};

type Call = { url: string; method: string; body: string; auth: string };

/** fetch falso con respuestas de texto: el feed CSV y la API REST de Supabase. */
function world(options: { csv?: string | (() => Response); products?: unknown[] }) {
  const calls: Call[] = [];
  const impl = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const url = String(input);
    calls.push({
      url,
      method: (init?.method ?? "GET").toUpperCase(),
      body: typeof init?.body === "string" ? init.body : "",
      auth: new Headers(init?.headers).get("authorization") ?? "",
    });
    if (url.startsWith("https://proveedor.example/")) {
      if (typeof options.csv === "function") return options.csv();
      return new Response(options.csv ?? "", { status: 200 });
    }
    if (url.includes("/rest/v1/supplier_feeds") && (init?.method ?? "GET") === "GET") {
      return Response.json([{ supplier_id: "s1", url: "https://proveedor.example/feed.csv" }]);
    }
    if (url.includes("/rest/v1/products")) return Response.json(options.products ?? []);
    if (url.includes("/rpc/apply_stock_changes")) return Response.json(2);
    return Response.json([]);
  };
  return { fetch: impl as typeof fetch, calls };
}

const products = [
  { id: "p1", name: "Jarra", supplier_id: "s1", supplier_sku: "BL-JARRA", stock: 5, cost_cents: 900, lead_days: 5, archived: false, product_variants: [] },
  {
    id: "p2", name: "Camisa", supplier_id: "s1", supplier_sku: "BL-CAMISA", stock: null, cost_cents: 1500, lead_days: 4, archived: false,
    product_variants: [{ id: "v1", size: "M", color: "Azul", supplier_sku: "BL-CAMISA-M", stock: 2, cost_cents: 1500 }],
  },
  ...Array.from({ length: 10 }, (_, i) => ({
    id: `x${i}`, name: `Otra ${i}`, supplier_id: "s1", supplier_sku: `OT-${i}`, stock: 1, cost_cents: 100, lead_days: 3, archived: false, product_variants: [],
  })),
];

describe("worker: sincronización de stock", () => {
  it("descarga el feed, calcula el diff y aplica con la service role", async () => {
    const { fetch, calls } = world({ csv: "sku;stock;coste\nBL-JARRA;9;9,50\nBL-CAMISA-M;2;15\nNOEXISTE;1;1\n", products });
    const result = await runStockSync(env, fetch, new Date(CLOCK_START), { logSink: () => {} });
    assert.equal(result.skipped, false);
    assert.deepEqual(result.results, [{ supplierId: "s1", status: "ok", changes: 2 }]);
    const rpc = calls.find((call) => call.url.endsWith("/rpc/apply_stock_changes"));
    assert.equal(rpc?.auth, "Bearer service");
    assert.deepEqual(JSON.parse(rpc?.body ?? "{}"), {
      p_supplier_id: "s1",
      p_source: "feed",
      p_changes: [{ kind: "product", id: "p1", stock: 9, cost_cents: 950 }],
    });
    const patch = calls.find((call) => call.method === "PATCH");
    assert.match(patch?.url ?? "", /supplier_feeds\?supplier_id=eq\.s1/);
    assert.equal(JSON.parse(patch?.body ?? "{}").last_status, "ok");
  });

  it("no aplica un feed que cambiaría casi todo ni uno vacío, y lo anota", async () => {
    const all = products.map((p) => `${p.supplier_sku};99;9`).join("\n");
    const suspicious = await runStockSync(env, world({ csv: all, products }).fetch, new Date(CLOCK_START), { logSink: () => {} });
    assert.match(suspicious.results[0]?.status ?? "", /^revisar/);
    const empty = world({ csv: "", products });
    const result = await runStockSync(env, empty.fetch, new Date(CLOCK_START), { logSink: () => {} });
    assert.match(result.results[0]?.status ?? "", /^error/);
    assert.ok(!empty.calls.some((call) => call.url.includes("apply_stock_changes")));
  });

  it("sin service role no hace nada, y el cron lo enruta", async () => {
    const quiet = world({});
    assert.deepEqual(await runStockSync({}, quiet.fetch, new Date(CLOCK_START)), { skipped: true, results: [] });
    const w = world({ csv: "BL-JARRA;5;9", products });
    const lines: string[] = [];
    await handleScheduled(CRON_STOCK, env, w.fetch, new Date(CLOCK_START), (line) => lines.push(line));
    assert.ok(lines.some((line) => line.includes("cron_stock_sync")));
  });

  it("límites de descarga: tamaño, redirección, error HTTP, URL insegura y tiempo", async () => {
    const big = (): Response => new Response("a".repeat(2000), { status: 200 });
    await assert.rejects(downloadFeed("https://proveedor.example/f.csv", world({ csv: big }).fetch, { maxBytes: 1000 }), /demasiado grande/);
    await assert.rejects(
      downloadFeed("https://proveedor.example/f.csv", world({ csv: () => new Response("", { status: 302, headers: { location: "https://x.example" } }) }).fetch),
      /redirige/,
    );
    await assert.rejects(downloadFeed("https://proveedor.example/f.csv", world({ csv: () => new Response("", { status: 500 }) }).fetch), /500/);
    await assert.rejects(downloadFeed("http://proveedor.example/f.csv", world({}).fetch), /https/);
    const slow = ((_: RequestInfo | URL, init?: RequestInit) =>
      new Promise((_resolve, reject) => {
        init?.signal?.addEventListener("abort", () => reject(Object.assign(new Error("abort"), { name: "AbortError" })));
      })) as typeof fetch;
    await assert.rejects(downloadFeed("https://proveedor.example/f.csv", slow, { timeoutMs: 20 }), /tardó demasiado/);
  });
});
