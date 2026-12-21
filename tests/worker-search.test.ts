import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { EmbeddingProvider } from "../src/application/ports/embedding-provider";
import { cosineSimilarity, rankBySimilarity, reorderByIds } from "../src/domain/catalog/semantic";
import type { AiBinding, Env } from "../worker/env";
import { handleRequest } from "../worker/index";
import { createWorkersAiEmbeddings, semanticOrder } from "../worker/search-api";
import { fakeFetch, makeDeps, request } from "./helpers/worker-fakes";

/** Vectores a mano: eje 0 = «luz», eje 1 = «bebida», eje 2 = «papel». */
const AXES: Record<string, number[]> = {
  lampara: [1, 0, 0],
  taza: [0, 1, 0],
  cuaderno: [0, 0, 1],
};
function vectorFor(text: string): number[] {
  const lower = text.toLowerCase();
  if (/(luz|alumbra|lampara|lámpara)/.test(lower)) return AXES.lampara as number[];
  if (/(cafe|café|beber|taza)/.test(lower)) return AXES.taza as number[];
  if (/(escribir|cuaderno|papel)/.test(lower)) return AXES.cuaderno as number[];
  return [0.01, 0.01, 0.01];
}

class FakeAi implements AiBinding {
  calls: { model: string; text: string[] }[] = [];
  fail = false;
  async run(model: string, input: { text: string[] }) {
    this.calls.push({ model, text: input.text });
    if (this.fail) throw new Error("modelo caído");
    return { data: input.text.map(vectorFor) };
  }
}

const rows = [
  { id: "p-lampara", name: "Lámpara de mesa", category: "Hogar", description: "Para alumbrar la mesa" },
  { id: "p-taza", name: "Taza verde", category: "Cocina", description: "Para el café de la mañana" },
  { id: "p-cuaderno", name: "Cuaderno de lino", category: "Papelería", description: "Para escribir a mano" },
];

const env = (ai?: AiBinding): Env => ({ SUPABASE_URL: "https://abc.supabase.co", SUPABASE_ANON_KEY: "anon", AI: ai });

describe("búsqueda semántica: dominio", () => {
  it("similitud coseno, ranking con umbral y reordenación", () => {
    assert.equal(cosineSimilarity([1, 0], [1, 0]), 1);
    assert.equal(cosineSimilarity([1, 0], [0, 1]), 0);
    assert.equal(cosineSimilarity([], []), 0);
    assert.equal(cosineSimilarity([0, 0], [1, 1]), 0);
    const ranked = rankBySimilarity([1, 0], [
      { id: "b", vector: [0.5, 0.5] },
      { id: "a", vector: [1, 0] },
      { id: "c", vector: [0, 1] },
    ]);
    assert.deepEqual(ranked.map((r) => r.id), ["a", "b"]);
    assert.deepEqual(reorderByIds([{ id: "x" }, { id: "y" }, { id: "z" }], ["z", "q", "z", "x"]).map((i) => i.id), ["z", "x", "y"]);
  });
});

describe("worker: GET /api/search", () => {
  it("sin binding AI queda desactivado y no llama a nada", async () => {
    const { fetch, calls } = fakeFetch(() => ({ body: [] }));
    const response = await handleRequest(request("/api/search?q=luz"), env(), makeDeps({ fetch }));
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { enabled: false, ids: [] });
    assert.equal(calls.length, 0);
  });

  it("con AI falso ordena las piezas por parecido semántico", async () => {
    const ai = new FakeAi();
    const { fetch, calls } = fakeFetch((call) => (call.url.includes("/rest/v1/products") ? { body: rows } : undefined));
    const response = await handleRequest(request("/api/search?q=algo%20que%20alumbra"), env(ai), makeDeps({ fetch }));
    assert.deepEqual(await response.json(), { enabled: true, ids: ["p-lampara"] });
    const query = calls[0]?.url ?? "";
    assert.match(query, /active=eq\.true/);
    assert.match(query, /archived=eq\.false/);
    assert.equal(calls[0]?.headers.authorization, "Bearer anon");
    assert.equal(ai.calls[0]?.model, "@cf/baai/bge-m3");
    assert.equal(ai.calls[0]?.text[0], "algo que alumbra");
  });

  it("consultas cortas no gastan IA y los fallos del modelo no rompen la tienda", async () => {
    const ai = new FakeAi();
    const { fetch } = fakeFetch((call) => (call.url.includes("/rest/v1/products") ? { body: rows } : undefined));
    const short = await handleRequest(request("/api/search?q=a"), env(ai), makeDeps({ fetch }));
    assert.deepEqual(await short.json(), { enabled: true, ids: [] });
    assert.equal(ai.calls.length, 0);
    ai.fail = true;
    const broken = await handleRequest(request("/api/search?q=cafe%20caliente"), env(ai), makeDeps({ fetch }));
    assert.equal(broken.status, 200);
    assert.deepEqual(await broken.json(), { enabled: false, ids: [], reason: "ia_no_disponible" });
  });

  it("sin conexión a Supabase no hay catálogo que ordenar", async () => {
    const response = await handleRequest(request("/api/search?q=luz"), { AI: new FakeAi() }, makeDeps());
    assert.deepEqual(await response.json(), { enabled: true, ids: [], reason: "sin_catalogo" });
  });

  it("limita las peticiones por IP", async () => {
    const deps = makeDeps({ fetch: fakeFetch(() => ({ body: [] })).fetch });
    let last = 200;
    for (let i = 0; i < 35; i += 1) last = (await handleRequest(request("/api/search?q=luz"), env(), deps)).status;
    assert.equal(last, 429);
  });
});

describe("worker: adaptador de Workers AI", () => {
  it("reutiliza vectores ya calculados y valida el formato", async () => {
    const ai = new FakeAi();
    const provider = createWorkersAiEmbeddings(ai, "modelo-x");
    const cache = new Map<string, number[]>();
    const first = await semanticOrder(provider, "luz", rows, cache);
    assert.equal(first[0]?.id, "p-lampara");
    assert.equal(ai.calls[0]?.text.length, 1 + rows.length);
    await semanticOrder(provider, "café", rows, cache);
    assert.equal(ai.calls[1]?.text.length, 1, "solo se embebe la consulta nueva");
    assert.equal(ai.calls[1]?.model, "modelo-x");

    const bad: EmbeddingProvider = createWorkersAiEmbeddings({ run: async () => ({ data: [[1]] }) });
    await assert.rejects(bad.embed(["a", "b"]), /formato inesperado/);
  });
});
