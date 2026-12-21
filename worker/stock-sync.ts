import type { Env } from "./env";
import { createLogger } from "./logger";
import { serviceClient, type SupabaseRest } from "./supabase";
import {
  changesPayload,
  diffStock,
  FEED_MAX_BYTES,
  feedUrlProblem,
  isSuspiciousDiff,
  parseStockCsv,
} from "../src/domain/supplier/stock-feed";
import { stockTargetsOf } from "../src/domain/supplier/supplier-portal";

export const FEED_TIMEOUT_MS = 10_000;
export const MAX_FEEDS_PER_RUN = 50;

type FeedRow = { supplier_id: string; url: string };
type ProductRow = {
  id: string;
  name: string;
  supplier_id: string;
  supplier_sku: string;
  stock: number | null;
  cost_cents: number;
  lead_days: number;
  archived: boolean;
  product_variants: { id: string; size: string; color: string; supplier_sku: string; stock: number | null; cost_cents: number }[];
};

/** Descarga el feed con tiempo y tamaño máximos. No sigue redirecciones. Lanza si algo no cuadra. */
export async function downloadFeed(
  url: string,
  fetchFn: typeof fetch,
  options: { timeoutMs?: number; maxBytes?: number } = {},
): Promise<string> {
  const problem = feedUrlProblem(url);
  if (problem) throw new Error(problem);
  const maxBytes = options.maxBytes ?? FEED_MAX_BYTES;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), options.timeoutMs ?? FEED_TIMEOUT_MS);
  try {
    const response = await fetchFn(url, {
      signal: controller.signal,
      redirect: "manual",
      headers: { accept: "text/csv, text/plain;q=0.9, */*;q=0.1" },
    });
    if (response.status >= 300 && response.status < 400) throw new Error("El feed redirige: usa la URL final.");
    if (!response.ok) throw new Error(`El feed respondió ${response.status}.`);
    const declared = Number(response.headers.get("content-length") ?? 0);
    if (declared > maxBytes) throw new Error("El feed es demasiado grande.");
    if (!response.body) return "";
    const reader = response.body.getReader();
    const chunks: Uint8Array[] = [];
    let total = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel();
        throw new Error("El feed es demasiado grande.");
      }
      chunks.push(value);
    }
    const bytes = new Uint8Array(total);
    let offset = 0;
    for (const chunk of chunks) {
      bytes.set(chunk, offset);
      offset += chunk.byteLength;
    }
    return new TextDecoder("utf-8").decode(bytes);
  } catch (error) {
    if (error instanceof Error && error.name === "AbortError") throw new Error("El feed tardó demasiado en responder.");
    throw error;
  } finally {
    clearTimeout(timer);
  }
}

export type FeedResult = { supplierId: string; status: string; changes: number };

async function syncOne(db: SupabaseRest, feed: FeedRow, fetchFn: typeof fetch): Promise<FeedResult> {
  const text = await downloadFeed(feed.url, fetchFn);
  const parsed = parseStockCsv(text);
  if (parsed.rows.length === 0) {
    return { supplierId: feed.supplier_id, status: `error: ${parsed.issues[0]?.message ?? "feed sin filas"}`, changes: 0 };
  }
  const products = await db.select<ProductRow>(
    "products",
    `select=id,name,supplier_id,supplier_sku,stock,cost_cents,lead_days,archived,product_variants(id,size,color,supplier_sku,stock,cost_cents)&supplier_id=eq.${encodeURIComponent(feed.supplier_id)}&limit=5000`,
  );
  const targets = stockTargetsOf(
    products.map((row) => ({
      id: row.id,
      name: row.name,
      supplierId: row.supplier_id,
      supplierSku: row.supplier_sku,
      stock: row.stock,
      costCents: row.cost_cents,
      leadDays: row.lead_days,
      archived: row.archived,
      variants: row.product_variants.map((variant) => ({
        id: variant.id,
        size: variant.size,
        color: variant.color,
        supplierSku: variant.supplier_sku,
        stock: variant.stock,
        costCents: variant.cost_cents,
      })),
    })),
    feed.supplier_id,
  );
  const diff = diffStock(targets, parsed.rows);
  if (isSuspiciousDiff(diff, targets.length)) {
    return { supplierId: feed.supplier_id, status: `revisar: cambiaría ${diff.changes.length} de ${targets.length} piezas`, changes: 0 };
  }
  if (diff.changes.length === 0) return { supplierId: feed.supplier_id, status: "sin cambios", changes: 0 };
  const applied = await db.rpc<number>("apply_stock_changes", {
    p_supplier_id: feed.supplier_id,
    p_changes: changesPayload(diff.changes),
    p_source: "feed",
  });
  const note = parsed.issues.length > 0 ? ` (${parsed.issues.length} filas ignoradas)` : "";
  return { supplierId: feed.supplier_id, status: `ok${note}`, changes: Number(applied) || 0 };
}

/** Cron: recorre los feeds activos, aplica con la service role y anota el resultado en cada feed. */
export async function runStockSync(
  env: Env,
  fetchFn: typeof fetch,
  now: Date,
  options: { logSink?: (line: string) => void } = {},
): Promise<{ skipped: boolean; results: FeedResult[] }> {
  const db = await serviceClient(env, fetchFn);
  if (!db) return { skipped: true, results: [] };
  const log = createLogger(options.logSink, { job: "stock-sync" });
  const feeds = await db.select<FeedRow>("supplier_feeds", `select=supplier_id,url&enabled=eq.true&limit=${MAX_FEEDS_PER_RUN}`);
  const results: FeedResult[] = [];
  for (const feed of feeds) {
    let result: FeedResult;
    try {
      result = await syncOne(db, feed, fetchFn);
    } catch (error) {
      result = { supplierId: feed.supplier_id, status: `error: ${error instanceof Error ? error.message : "desconocido"}`.slice(0, 200), changes: 0 };
    }
    results.push(result);
    log.log(result.status.startsWith("error") ? "warn" : "info", "stock_feed", { supplier: result.supplierId, status: result.status, changes: result.changes });
    await db
      .patch("supplier_feeds", `supplier_id=eq.${encodeURIComponent(feed.supplier_id)}`, {
        last_run_at: now.toISOString(),
        last_status: result.status,
        last_changes: result.changes,
      })
      .catch(() => undefined);
  }
  return { skipped: false, results };
}
