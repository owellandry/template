import type { InvoiceRecord } from "@/domain/invoice/verifactu";

/** Lectura de los registros de facturación (solo lectura: son inmutables). */
export type InvoiceRecordRepository = {
  /** Registro de una factura, o null si es anterior al registro o aún no existe. */
  forInvoice: (invoiceId: string) => Promise<InvoiceRecord | null>;
  /** Toda la cadena, por orden, para verificarla. */
  chain: () => Promise<InvoiceRecord[]>;
};
