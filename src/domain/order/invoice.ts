import type { Order } from "./order";

export const DEFAULT_VAT_BP = 2100;

/** Tipo de IVA en puntos básicos (2100 = 21 %). */
export function vatBpFromPercent(percent: number): number {
  if (!Number.isFinite(percent) || percent < 0 || percent > 50) throw new Error("El IVA tiene que estar entre 0 y 50 %.");
  return Math.round(percent * 100);
}

export function percentLabel(vatBp: number): string {
  return `${(vatBp / 100).toLocaleString("es-ES", { maximumFractionDigits: 2 })} %`;
}

function roundHalfAway(value: number): number {
  return value < 0 ? -Math.round(-value) : Math.round(value);
}

/** Desglosa un importe con IVA incluido: base redondeada y cuota = bruto − base (así suman siempre). */
export function splitVat(grossCents: number, vatBp: number): { netCents: number; vatCents: number; grossCents: number } {
  const netCents = roundHalfAway((grossCents * 10_000) / (10_000 + vatBp));
  return { netCents, vatCents: grossCents - netCents, grossCents };
}

export type InvoiceLine = {
  id: string;
  description: string;
  qty: number;
  unitGrossCents: number;
  netCents: number;
  vatCents: number;
  grossCents: number;
};

export type InvoiceTotals = { netCents: number; vatCents: number; grossCents: number };

/** Líneas de factura de un pedido: piezas, descuento (negativo) y envío. El IVA se redondea por línea. */
export function invoiceLines(order: Order, vatBp: number): { lines: InvoiceLine[]; totals: InvoiceTotals } {
  const lines: InvoiceLine[] = [];
  const push = (id: string, description: string, qty: number, grossCents: number) => {
    const split = splitVat(grossCents, vatBp);
    lines.push({
      id,
      description,
      qty,
      unitGrossCents: qty > 0 ? Math.round(grossCents / qty) : grossCents,
      netCents: split.netCents,
      vatCents: split.vatCents,
      grossCents,
    });
  };
  for (const item of order.items) {
    push(item.id, item.variantLabel ? `${item.name} · ${item.variantLabel}` : item.name, item.qty, item.unitPriceCents * item.qty);
  }
  if (order.discountCents > 0) push("descuento", order.couponCode ? `Descuento (${order.couponCode})` : "Descuento", 1, -order.discountCents);
  if (order.shippingCents > 0) push("envio", "Envío", 1, order.shippingCents);
  const totals = lines.reduce<InvoiceTotals>(
    (sum, line) => ({
      netCents: sum.netCents + line.netCents,
      vatCents: sum.vatCents + line.vatCents,
      grossCents: sum.grossCents + line.grossCents,
    }),
    { netCents: 0, vatCents: 0, grossCents: 0 },
  );
  return { lines, totals };
}

/** Una factura emitida: el número lo da el servidor y no se repite ni deja huecos. */
export type Invoice = {
  id: string;
  orderId: string;
  series: string;
  number: number;
  vatBp: number;
  issuedAt: string;
};

export function invoiceSeries(date: Date): string {
  return `F${date.getUTCFullYear()}`;
}

export function formatInvoiceNumber(series: string, number: number): string {
  return `${series}-${String(number).padStart(4, "0")}`;
}

/** Se factura lo cobrado o por cobrar; un pedido cancelado o reembolsado no. */
export function canInvoice(status: Order["status"]): boolean {
  return status !== "cancelado" && status !== "reembolsado";
}

export function nextInvoiceNumber(invoices: Invoice[], series: string): number {
  return invoices.filter((invoice) => invoice.series === series).reduce((max, invoice) => Math.max(max, invoice.number), 0) + 1;
}
