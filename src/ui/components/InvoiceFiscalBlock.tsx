import { useEffect, useMemo, useState } from "react";
import { formatInvoiceNumber, type Invoice } from "@/domain/order/invoice";
import { qrPath } from "@/domain/invoice/qr";
import { expeditionDate, qrUrl, type InvoiceRecord } from "@/domain/invoice/verifactu";
import { brand } from "@/domain/shared/brand";
import { createInvoiceRecordRepository } from "@/infrastructure/invoice-records";

/**
 * QR de cotejo y huella del registro de la factura. Sale en la versión impresa.
 * Registro local, sin envío a la AEAT: ver docs/verifactu.md.
 */
export function InvoiceFiscalBlock({ invoice, grossCents }: { invoice: Invoice; grossCents: number }) {
  const [record, setRecord] = useState<InvoiceRecord | null>(null);

  useEffect(() => {
    let live = true;
    void createInvoiceRecordRepository()
      .forInvoice(invoice.id)
      .then(
        (found) => live && setRecord(found),
        () => live && setRecord(null),
      );
    return () => {
      live = false;
    };
  }, [invoice.id]);

  // Si hay registro se usa lo sellado (es lo que se cotejaría); si no, se deduce de la factura.
  const url = useMemo(
    () =>
      qrUrl(
        record ?? {
          issuerTaxId: brand.taxId,
          invoiceNumber: formatInvoiceNumber(invoice.series, invoice.number),
          issueDate: expeditionDate(invoice.issuedAt),
          grossTotalCents: grossCents,
        },
      ),
    [record, invoice, grossCents],
  );
  const qr = useMemo(() => qrPath(url), [url]);

  return (
    <div className="doc-fiscal" style={{ display: "flex", gap: 16, alignItems: "center", marginTop: 16 }}>
      <svg
        viewBox={`0 0 ${qr.size} ${qr.size}`}
        width={120}
        height={120}
        shapeRendering="crispEdges"
        role="img"
        aria-label="Código QR de cotejo de la factura"
      >
        <rect width={qr.size} height={qr.size} fill="#fff" />
        <path d={qr.d} fill="#000" />
      </svg>
      <div>
        <p className="muted" style={{ margin: 0 }}>
          QR de cotejo (registro local de pruebas, no homologado).
        </p>
        {record ? (
          <p className="muted" style={{ margin: 0, wordBreak: "break-all" }}>
            Registro n.º {record.seq} · huella {record.hash.slice(0, 16)}…
          </p>
        ) : (
          <p className="muted" style={{ margin: 0 }}>Esta factura es anterior al registro de facturación y no tiene huella.</p>
        )}
        {!brand.taxId ? <p className="form-error" style={{ margin: 0 }}>Falta el NIF de la tienda: el QR no sirve hasta completarlo en Ajustes.</p> : null}
      </div>
    </div>
  );
}
