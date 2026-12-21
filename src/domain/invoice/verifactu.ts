/**
 * Registro de facturación local con huella encadenada (Veri*factu, solo la parte local).
 *
 * NO es un sistema homologado ni envía nada a la AEAT. Los nombres de campo, el orden de la
 * huella, el formato de fechas y la URL del QR están parametrizados abajo y marcados con
 * VERIFICAR: hay que contrastarlos con la especificación oficial vigente antes de usar esto
 * con facturas reales. Ver docs/verifactu.md.
 */

/** VERIFICAR con la especificación técnica de la huella (registro de alta). Orden y nombres exactos. */
export const ALTA_HASH_FIELDS = [
  "IDEmisorFactura",
  "NumSerieFactura",
  "FechaExpedicionFactura",
  "TipoFactura",
  "CuotaTotal",
  "ImporteTotal",
  "Huella",
  "FechaHoraHusoGenRegistro",
] as const;

export type AltaHashField = (typeof ALTA_HASH_FIELDS)[number];

/** VERIFICAR: URL base de cotejo por QR (producción y pruebas). */
export const QR_BASE_URL = "https://www2.agenciatributaria.gob.es/wlpl/TIKE-CONT/ValidarQR";
export const QR_TEST_BASE_URL = "https://prewww2.aeat.es/wlpl/TIKE-CONT/ValidarQR";

/** VERIFICAR: tipo de factura. F2 = simplificada (sin NIF del cliente), F1 = completa. */
export const DEFAULT_INVOICE_TYPE = "F2";

export const RECORD_TIME_ZONE = "Europe/Madrid";

export type InvoiceRecordInput = {
  /** NIF del emisor (de los datos de la marca). */
  issuerTaxId: string;
  /** Serie y número juntos, como salen en la factura: `F2026-0001`. */
  invoiceNumber: string;
  /** Fecha de expedición en formato `dd-mm-aaaa`. */
  issueDate: string;
  invoiceType: string;
  vatTotalCents: number;
  grossTotalCents: number;
  /** Huella del registro anterior; vacía en el primero de la cadena. */
  previousHash: string;
  /** Fecha, hora y huso del registro (ISO 8601 con desfase). */
  generatedAt: string;
};

export type InvoiceRecord = InvoiceRecordInput & {
  id: string;
  invoiceId: string;
  /** Posición en la cadena, desde 1. */
  seq: number;
  hash: string;
};

/** Importe con punto y dos decimales, sin separador de miles: `1234.50`. */
export function amountText(cents: number): string {
  if (!Number.isInteger(cents)) throw new Error("El importe tiene que estar en céntimos enteros.");
  const sign = cents < 0 ? "-" : "";
  const abs = Math.abs(cents);
  return `${sign}${Math.floor(abs / 100)}.${String(abs % 100).padStart(2, "0")}`;
}

function parts(date: Date, timeZone: string): Record<string, string> {
  const formatter = new Intl.DateTimeFormat("en-GB", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  });
  const out: Record<string, string> = {};
  for (const part of formatter.formatToParts(date)) out[part.type] = part.value;
  return out;
}

/** Fecha de expedición `dd-mm-aaaa` en la zona horaria de la tienda. */
export function expeditionDate(date: Date | string, timeZone = RECORD_TIME_ZONE): string {
  const p = parts(typeof date === "string" ? new Date(date) : date, timeZone);
  return `${p.day}-${p.month}-${p.year}`;
}

/** Marca de tiempo ISO 8601 con desfase (`2026-12-20T10:30:00+01:00`) en la zona de la tienda. */
export function zonedTimestamp(date: Date | string, timeZone = RECORD_TIME_ZONE): string {
  const value = typeof date === "string" ? new Date(date) : date;
  const p = parts(value, timeZone);
  const local = Date.UTC(Number(p.year), Number(p.month) - 1, Number(p.day), Number(p.hour), Number(p.minute), Number(p.second));
  const offsetMinutes = Math.round((local - Math.floor(value.getTime() / 1000) * 1000) / 60_000);
  const sign = offsetMinutes < 0 ? "-" : "+";
  const abs = Math.abs(offsetMinutes);
  const hh = String(Math.floor(abs / 60)).padStart(2, "0");
  const mm = String(abs % 60).padStart(2, "0");
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}:${p.second}${sign}${hh}:${mm}`;
}

/** Cadena que se resume con SHA-256: `Campo=valor&Campo=valor…`, en el orden de ALTA_HASH_FIELDS. */
export function hashPayload(input: InvoiceRecordInput): string {
  const values: Record<AltaHashField, string> = {
    IDEmisorFactura: input.issuerTaxId.trim(),
    NumSerieFactura: input.invoiceNumber.trim(),
    FechaExpedicionFactura: input.issueDate,
    TipoFactura: input.invoiceType,
    CuotaTotal: amountText(input.vatTotalCents),
    ImporteTotal: amountText(input.grossTotalCents),
    Huella: input.previousHash,
    FechaHoraHusoGenRegistro: input.generatedAt,
  };
  return ALTA_HASH_FIELDS.map((field) => `${field}=${values[field]}`).join("&");
}

/** SHA-256 en hexadecimal y mayúsculas. */
export async function sha256Hex(text: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("").toUpperCase();
}

export async function computeRecordHash(input: InvoiceRecordInput): Promise<string> {
  return sha256Hex(hashPayload(input));
}

/** Crea el siguiente registro de la cadena a partir del anterior (o `null` si es el primero). */
export async function sealRecord(
  input: Omit<InvoiceRecordInput, "previousHash">,
  previous: InvoiceRecord | null,
  ids: { id: string; invoiceId: string },
): Promise<InvoiceRecord> {
  const full: InvoiceRecordInput = { ...input, previousHash: previous?.hash ?? "" };
  return { ...full, ...ids, seq: (previous?.seq ?? 0) + 1, hash: await computeRecordHash(full) };
}

export type ChainProblem = { seq: number; reason: "huella" | "enlace" | "secuencia" };

/** Recorre la cadena y devuelve el primer registro que no cuadra (`null` si está íntegra). */
export async function verifyChain(records: InvoiceRecord[]): Promise<ChainProblem | null> {
  const sorted = [...records].sort((a, b) => a.seq - b.seq);
  let previous: InvoiceRecord | null = null;
  for (const [index, record] of sorted.entries()) {
    if (record.seq !== index + 1) return { seq: record.seq, reason: "secuencia" };
    if (record.previousHash !== (previous?.hash ?? "")) return { seq: record.seq, reason: "enlace" };
    if ((await computeRecordHash(record)) !== record.hash) return { seq: record.seq, reason: "huella" };
    previous = record;
  }
  return null;
}

/** URL de cotejo que va en el QR de la factura. VERIFICAR los nombres de parámetros. */
export function qrUrl(
  input: Pick<InvoiceRecordInput, "issuerTaxId" | "invoiceNumber" | "issueDate" | "grossTotalCents">,
  options: { test?: boolean } = {},
): string {
  const query = new URLSearchParams({
    nif: input.issuerTaxId.trim(),
    numserie: input.invoiceNumber.trim(),
    fecha: input.issueDate,
    importe: amountText(input.grossTotalCents),
  });
  return `${options.test ? QR_TEST_BASE_URL : QR_BASE_URL}?${query.toString()}`;
}

/** Cuota de IVA total de las líneas de una factura. */
export function vatTotalOf(lines: { vatCents: number }[]): number {
  return lines.reduce((sum, line) => sum + line.vatCents, 0);
}
