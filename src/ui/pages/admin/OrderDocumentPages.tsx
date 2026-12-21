import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useShop } from "@/application/shop/shop-context";
import {
  canInvoice,
  DEFAULT_VAT_BP,
  formatInvoiceNumber,
  invoiceLines,
  invoiceSeries,
  percentLabel,
  vatBpFromPercent,
  type Invoice,
} from "@/domain/order/invoice";
import type { Order } from "@/domain/order/order";
import { brand } from "@/domain/shared/brand";
import { euros } from "@/domain/shared/money";
import { formatDate } from "@/domain/shared/text";
import { useTitle } from "@/ui/hooks/use-title";
import { InvoiceFiscalBlock } from "@/ui/components/InvoiceFiscalBlock";

const VAT_KEY = "casa-lote-vat-percent";

function useOrder(): Order | undefined {
  const { id } = useParams();
  const { orders } = useShop();
  return orders.find((entry) => entry.id === id);
}

function NotFound() {
  return (
    <div className="page">
      <h1>Ese pedido no está.</h1>
      <Link to="/admin/pedidos">Volver</Link>
    </div>
  );
}

function Toolbar({ order, label }: { order: Order; label: string }) {
  return (
    <div className="doc-toolbar no-print">
      <Link to={`/admin/pedidos/${order.id}`}>← {order.number}</Link>
      <button className="btn solid" type="button" onClick={() => window.print()}>
        {label}
      </button>
    </div>
  );
}

function Parties({ order }: { order: Order }) {
  return (
    <div className="doc-parties">
      <div>
        <h2>{brand.legalName || brand.name}</h2>
        {brand.taxId ? <p>NIF/CIF: {brand.taxId}</p> : null}
        {brand.address ? <p>{brand.address}</p> : null}
        <p>{brand.supportEmail}</p>
      </div>
      <div>
        <h2>Cliente</h2>
        <p>
          {order.customerName}
          <br />
          {order.addressLine}
          <br />
          {order.postalCode} {order.city}
          <br />
          {order.country}
        </p>
        <p>{order.customerEmail}</p>
      </div>
    </div>
  );
}

/** Albarán: lo que lleva el paquete, sin precios. */
export function DeliveryNotePage() {
  const order = useOrder();
  useTitle(order ? `Albarán ${order.number}` : "Albarán");
  const { suppliers } = useShop();
  if (!order) return <NotFound />;
  return (
    <div className="page doc">
      <Toolbar order={order} label="Imprimir albarán" />
      <article className="doc-sheet">
        <h1>Albarán</h1>
        <p className="muted">
          Pedido {order.number} · {formatDate(order.createdAt)}
        </p>
        <Parties order={order} />
        <table className="admin-table">
          <thead>
            <tr>
              <th scope="col">Pieza</th>
              <th scope="col">Referencia</th>
              <th scope="col">Cantidad</th>
            </tr>
          </thead>
          <tbody>
            {order.items.map((item) => (
              <tr key={item.id}>
                <td>
                  {item.name}
                  {item.variantLabel ? ` · ${item.variantLabel}` : ""}
                </td>
                <td>
                  {item.supplierSku} · {suppliers.find((entry) => entry.id === item.supplierId)?.name ?? "Taller"}
                </td>
                <td>{item.qty}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {order.notes ? <p>Nota del cliente: {order.notes}</p> : null}
        {order.trackingNumber ? (
          <p>
            Seguimiento: {order.trackingCarrier ? `${order.trackingCarrier} · ` : ""}
            {order.trackingNumber}
          </p>
        ) : null}
      </article>
    </div>
  );
}

/** Factura con IVA incluido en los precios: la base y la cuota se desglosan por línea. */
export function InvoicePage() {
  const order = useOrder();
  const { getInvoice, issueInvoice } = useShop();
  useTitle(order ? `Factura ${order.number}` : "Factura");
  const [invoice, setInvoice] = useState<Invoice | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [percent, setPercent] = useState(() => {
    try {
      return localStorage.getItem(VAT_KEY) ?? String(DEFAULT_VAT_BP / 100);
    } catch {
      return String(DEFAULT_VAT_BP / 100);
    }
  });
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  useEffect(() => {
    if (!order) return;
    let live = true;
    void getInvoice(order.id).then(
      (found) => {
        if (!live) return;
        setInvoice(found);
        setLoaded(true);
      },
      (caught: unknown) => {
        if (!live) return;
        setError(caught instanceof Error ? caught.message : "No pude leer la factura.");
        setLoaded(true);
      },
    );
    return () => {
      live = false;
    };
  }, [order?.id, getInvoice]);

  if (!order) return <NotFound />;

  let vatBp = invoice?.vatBp ?? DEFAULT_VAT_BP;
  let vatError = "";
  if (!invoice) {
    try {
      vatBp = vatBpFromPercent(Number(percent.replace(",", ".")));
    } catch (caught) {
      vatError = caught instanceof Error ? caught.message : "IVA no válido.";
    }
  }
  const { lines, totals } = invoiceLines(order, vatBp);

  async function issue() {
    if (!order) return;
    setPending(true);
    setError("");
    try {
      const issued = await issueInvoice(order.id, vatBp);
      try {
        localStorage.setItem(VAT_KEY, String(issued.vatBp / 100));
      } catch {
        // Sin almacenamiento: el tipo se vuelve a elegir la próxima vez.
      }
      setInvoice(issued);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "No pude emitir la factura.");
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="page doc">
      <Toolbar order={order} label="Imprimir factura" />
      {!invoice && loaded ? (
        <div className="note-card stack no-print">
          {canInvoice(order.status) ? (
            <>
              <p>
                Todavía no hay factura. Al emitirla se le asigna el siguiente número de la serie {invoiceSeries(new Date())} y ya no se puede cambiar el IVA.
              </p>
              <label className="field">
                <span>IVA (%, los precios de la tienda ya lo incluyen)</span>
                <input inputMode="decimal" value={percent} onChange={(event) => setPercent(event.target.value)} />
              </label>
              {vatError ? <p className="form-error" role="alert">{vatError}</p> : null}
              <div className="form-actions">
                <button className="btn solid" type="button" disabled={pending || !!vatError} onClick={() => void issue()}>
                  {pending ? "Emitiendo…" : "Emitir factura"}
                </button>
              </div>
            </>
          ) : (
            <p>Un pedido cancelado o reembolsado no se factura.</p>
          )}
        </div>
      ) : null}
      {error ? <p className="form-error no-print" role="alert">{error}</p> : null}
      <article className="doc-sheet">
        <h1>{invoice ? `Factura ${formatInvoiceNumber(invoice.series, invoice.number)}` : "Factura (borrador)"}</h1>
        <p className="muted">
          Pedido {order.number} · {formatDate(invoice?.issuedAt ?? order.createdAt)}
        </p>
        <Parties order={order} />
        <table className="admin-table">
          <thead>
            <tr>
              <th scope="col">Concepto</th>
              <th scope="col">Cant.</th>
              <th scope="col">Base</th>
              <th scope="col">IVA {percentLabel(vatBp)}</th>
              <th scope="col">Total</th>
            </tr>
          </thead>
          <tbody>
            {lines.map((line) => (
              <tr key={line.id}>
                <td>{line.description}</td>
                <td>{line.qty}</td>
                <td>{euros(line.netCents)}</td>
                <td>{euros(line.vatCents)}</td>
                <td>{euros(line.grossCents)}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <th scope="row" colSpan={2}>Total</th>
              <td>{euros(totals.netCents)}</td>
              <td>{euros(totals.vatCents)}</td>
              <td>{euros(totals.grossCents)}</td>
            </tr>
          </tfoot>
        </table>
        {!brand.taxId || !brand.legalName ? (
          <p className="muted no-print">Faltan los datos fiscales de la tienda (razón social, NIF y dirección): complétalos en Ajustes.</p>
        ) : null}
        {invoice ? (
          <InvoiceFiscalBlock invoice={invoice} grossCents={totals.grossCents} />
        ) : null}
        <p className="muted doc-note">
          Factura generada por la tienda. El QR y la huella son un registro local de pruebas: no es un sistema Veri*factu homologado ni se envía a la AEAT. Si estás obligado, usa un software de facturación certificado.
        </p>
      </article>
    </div>
  );
}
