/**
 * Sincronización de stock con proveedores: parser puro de CSV `sku;stock;coste`, diff contra las
 * piezas y variantes del proveedor, y límites compartidos con el Worker.
 */

export const FEED_MAX_BYTES = 512 * 1024;
export const FEED_MAX_ROWS = 5000;
export const FEED_MAX_STOCK = 100_000;
export const FEED_MAX_COST_CENTS = 10_000_000;
/** Un feed que cambia más de este porcentaje de las piezas se aplica solo con confirmación (manual). */
export const FEED_SUSPICIOUS_RATIO = 0.6;

export type FeedRow = {
  sku: string;
  /** `null` = la columna venía vacía: no se toca el stock. */
  stock: number | null;
  costCents: number | null;
  line: number;
};

export type FeedIssue = { line: number; message: string };

export type FeedParse = { rows: FeedRow[]; issues: FeedIssue[] };

/** Una pieza (sin variantes) o una variante del proveedor, tal como está guardada. */
export type StockTarget = {
  kind: "product" | "variant";
  id: string;
  productId: string;
  productName: string;
  /** «M · Azul» en variantes, vacío en piezas. */
  label: string;
  sku: string;
  stock: number | null;
  costCents: number;
  leadDays: number;
};

export type StockChange = {
  kind: StockTarget["kind"];
  id: string;
  sku: string;
  name: string;
  stockFrom: number | null;
  stockTo: number | null;
  costFrom: number;
  costTo: number;
};

export type StockDiff = {
  changes: StockChange[];
  unchanged: number;
  /** SKU del feed que no existe en el proveedor. */
  unknownSkus: string[];
  /** Piezas del proveedor que el feed no menciona (no se tocan). */
  missing: number;
};

function detectDelimiter(header: string): string {
  const counts = [";", ",", "\t"].map((delimiter) => [delimiter, header.split(delimiter).length] as const);
  return counts.sort((a, b) => b[1] - a[1])[0]?.[0] ?? ";";
}

/** Divide una línea respetando comillas dobles (`"a;b";3`). */
function splitLine(line: string, delimiter: string): string[] {
  const cells: string[] = [];
  let current = "";
  let quoted = false;
  for (let i = 0; i < line.length; i += 1) {
    const char = line[i] as string;
    if (quoted) {
      if (char === '"' && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else if (char === '"') quoted = false;
      else current += char;
    } else if (char === '"') quoted = true;
    else if (char === delimiter) {
      cells.push(current);
      current = "";
    } else current += char;
  }
  cells.push(current);
  return cells.map((cell) => cell.trim());
}

/** «9,50», «9.50» o «1.234,50» → céntimos. `null` si no es un importe válido. */
export function parseMoneyCents(text: string): number | null {
  let value = text.trim().replace(/[€\s]/g, "");
  if (!value) return null;
  if (value.includes(",") && value.includes(".")) {
    value = value.lastIndexOf(",") > value.lastIndexOf(".") ? value.replace(/\./g, "").replace(",", ".") : value.replace(/,/g, "");
  } else {
    value = value.replace(",", ".");
  }
  if (!/^\d+(\.\d{1,2})?$/.test(value)) return null;
  return Math.round(Number(value) * 100);
}

export function normalizeSku(sku: string): string {
  return sku.trim().toUpperCase();
}

/**
 * Lee el CSV. Acepta `;`, `,` o tabulador, cabecera opcional (`sku;stock;coste`), BOM y saltos
 * de línea de Windows. Los errores no paran la lectura: se devuelven como avisos por línea.
 */
export function parseStockCsv(input: string): FeedParse {
  const issues: FeedIssue[] = [];
  const rows: FeedRow[] = [];
  const text = input.replace(/^\uFEFF/, "");
  if (new TextEncoder().encode(text).length > FEED_MAX_BYTES) {
    return { rows, issues: [{ line: 0, message: `El archivo supera ${FEED_MAX_BYTES / 1024} KB.` }] };
  }
  const lines = text.split(/\r\n|\n|\r/);
  const first = lines.find((line) => line.trim() !== "");
  if (!first) return { rows, issues: [{ line: 0, message: "El archivo está vacío." }] };
  const delimiter = detectDelimiter(first);
  const seen = new Set<string>();

  lines.forEach((raw, index) => {
    const line = index + 1;
    if (raw.trim() === "") return;
    const cells = splitLine(raw, delimiter);
    const head = (cells[0] ?? "").toLowerCase();
    if (rows.length === 0 && issues.length === 0 && (head === "sku" || head === "referencia" || head === "ref") && !/^\d/.test(cells[1] ?? "")) {
      return;
    }
    if (rows.length >= FEED_MAX_ROWS) {
      if (!issues.some((issue) => issue.message.startsWith("Más de"))) {
        issues.push({ line, message: `Más de ${FEED_MAX_ROWS} filas: el resto se ignora.` });
      }
      return;
    }
    const sku = normalizeSku(cells[0] ?? "");
    if (!sku || sku.length > 40) {
      issues.push({ line, message: "Falta el SKU o es demasiado largo." });
      return;
    }
    if (cells.length < 2 || cells.length > 3) {
      issues.push({ line, message: "Se esperan 2 o 3 columnas: sku;stock;coste." });
      return;
    }
    if (seen.has(sku)) {
      issues.push({ line, message: `El SKU ${sku} está repetido.` });
      return;
    }
    const stockText = cells[1] ?? "";
    let stock: number | null = null;
    if (stockText !== "") {
      if (!/^\d+$/.test(stockText) || Number(stockText) > FEED_MAX_STOCK) {
        issues.push({ line, message: `Stock no válido para ${sku}: «${stockText}».` });
        return;
      }
      stock = Number(stockText);
    }
    const costText = cells[2] ?? "";
    let costCents: number | null = null;
    if (costText !== "") {
      costCents = parseMoneyCents(costText);
      if (costCents === null || costCents > FEED_MAX_COST_CENTS) {
        issues.push({ line, message: `Coste no válido para ${sku}: «${costText}».` });
        return;
      }
    }
    if (stock === null && costCents === null) {
      issues.push({ line, message: `${sku} no trae stock ni coste.` });
      return;
    }
    seen.add(sku);
    rows.push({ sku, stock, costCents, line });
  });
  return { rows, issues };
}

/** Compara el feed con lo guardado. Solo devuelve lo que realmente cambia. */
export function diffStock(targets: StockTarget[], rows: FeedRow[]): StockDiff {
  const bySku = new Map<string, StockTarget[]>();
  for (const target of targets) {
    const key = normalizeSku(target.sku);
    bySku.set(key, [...(bySku.get(key) ?? []), target]);
  }
  const changes: StockChange[] = [];
  const unknownSkus: string[] = [];
  const touched = new Set<string>();
  let unchanged = 0;
  for (const row of rows) {
    const found = bySku.get(row.sku);
    if (!found) {
      unknownSkus.push(row.sku);
      continue;
    }
    for (const target of found) {
      touched.add(`${target.kind}:${target.id}`);
      const stockTo = row.stock === null ? target.stock : row.stock;
      const costTo = row.costCents === null ? target.costCents : row.costCents;
      if (stockTo === target.stock && costTo === target.costCents) {
        unchanged += 1;
        continue;
      }
      changes.push({
        kind: target.kind,
        id: target.id,
        sku: target.sku,
        name: target.label ? `${target.productName} · ${target.label}` : target.productName,
        stockFrom: target.stock,
        stockTo,
        costFrom: target.costCents,
        costTo,
      });
    }
  }
  return { changes, unchanged, unknownSkus, missing: targets.filter((target) => !touched.has(`${target.kind}:${target.id}`)).length };
}

/** Cambios en el formato que espera la RPC `apply_stock_changes`. */
export function changesPayload(changes: StockChange[]): { kind: string; id: string; stock: number | null; cost_cents: number }[] {
  return changes.map((change) => ({ kind: change.kind, id: change.id, stock: change.stockTo, cost_cents: change.costTo }));
}

/** Frena feeds rotos: si casi todo cambia (o el stock se vacía), conviene revisarlo antes de aplicar. */
export function isSuspiciousDiff(diff: StockDiff, totalTargets: number): boolean {
  if (totalTargets < 5) return false;
  return diff.changes.length / totalTargets > FEED_SUSPICIOUS_RATIO;
}

/** Solo https y sin direcciones locales o literales de IP (el Worker no debe llamar a la red interna). */
export function feedUrlProblem(raw: string): string | null {
  let url: URL;
  try {
    url = new URL(raw.trim());
  } catch {
    return "La URL del feed no es válida.";
  }
  if (url.protocol !== "https:") return "El feed tiene que ser https.";
  if (raw.length > 500) return "La URL es demasiado larga.";
  const host = url.hostname.toLowerCase();
  if (host === "localhost" || host.endsWith(".localhost") || host.endsWith(".local") || host.endsWith(".internal")) {
    return "No se admiten direcciones locales.";
  }
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(host) || host.startsWith("[")) return "Usa un nombre de dominio, no una IP.";
  return null;
}
