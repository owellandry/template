import type { InvoiceRecordRepository } from "@/application/ports/invoice-records";
import type { InvoiceRecord } from "@/domain/invoice/verifactu";
import { createDemoInvoiceRecordRepository } from "@/infrastructure/demo/demo-invoice-records";
import { createDemoStore } from "@/infrastructure/demo/demo-store";
import { supabaseConfigured } from "@/infrastructure/supabase/supabase-config";

type RecordRow = {
  id: string;
  invoice_id: string;
  seq: number;
  issuer_tax_id: string;
  invoice_number: string;
  issue_date: string;
  invoice_type: string;
  vat_total_cents: number;
  gross_total_cents: number;
  previous_hash: string;
  generated_at: string;
  hash: string;
};

export function toInvoiceRecord(row: RecordRow): InvoiceRecord {
  return {
    id: row.id,
    invoiceId: row.invoice_id,
    seq: Number(row.seq),
    issuerTaxId: row.issuer_tax_id,
    invoiceNumber: row.invoice_number,
    issueDate: row.issue_date,
    invoiceType: row.invoice_type,
    vatTotalCents: row.vat_total_cents,
    grossTotalCents: row.gross_total_cents,
    previousHash: row.previous_hash,
    generatedAt: row.generated_at,
    hash: row.hash,
  };
}

/** El cliente de Supabase se carga bajo demanda: quien usa la demo no lo descarga. */
async function clientTools() {
  const [{ supabase }, { raise }] = await Promise.all([
    import("@/infrastructure/supabase/supabase-client"),
    import("@/infrastructure/supabase/supabase-errors"),
  ]);
  return { supabase, raise };
}

/** Registros de facturación: solo lectura, de la demo o de Supabase (tabla inmutable `invoice_records`). */
export function createInvoiceRecordRepository(): InvoiceRecordRepository {
  if (supabaseConfigured()) {
    return {
      async forInvoice(invoiceId) {
        const { supabase, raise } = await clientTools();
        const { data, error } = await supabase().from("invoice_records").select("*").eq("invoice_id", invoiceId).maybeSingle();
        raise(error);
        return data ? toInvoiceRecord(data as RecordRow) : null;
      },
      async chain() {
        const { supabase, raise } = await clientTools();
        const { data, error } = await supabase().from("invoice_records").select("*").order("seq").limit(10000);
        raise(error);
        return ((data ?? []) as RecordRow[]).map(toInvoiceRecord);
      },
    };
  }
  return createDemoInvoiceRecordRepository(createDemoStore());
}
