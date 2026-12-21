import type { InvoiceRecordRepository } from "@/application/ports/invoice-records";
import type { DemoStore } from "./demo-store";

export function createDemoInvoiceRecordRepository(store: DemoStore): InvoiceRecordRepository {
  return {
    async forInvoice(invoiceId) {
      return (store.read().invoiceRecords ?? []).find((record) => record.invoiceId === invoiceId) ?? null;
    },
    async chain() {
      return [...(store.read().invoiceRecords ?? [])].sort((a, b) => a.seq - b.seq);
    },
  };
}
