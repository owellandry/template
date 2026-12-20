import { useEffect, useState, type ReactNode } from "react";
import { Link, useParams } from "react-router-dom";
import { StatusPill } from "@/ui/components/visuals";
import { nextStatusLabel, paymentLabel, statusMeta, statusOrder } from "@/ui/labels";
import { nextStatus } from "@/domain/order/order-status";
import { supplierPurchases } from "@/domain/order/purchase-order";
import { useShop } from "@/application/shop/shop-context";
import { euros } from "@/domain/shared/money";
import { formatDate } from "@/domain/shared/text";
import { useTitle } from "@/ui/hooks/use-title";
import type { OrderStatus } from "@/domain/order/order";
import { returnReasons } from "@/domain/order/returns";

export function OrderPage() {
  const { id } = useParams();
  const { orders, suppliers, updateOrder, resolveReturn } = useShop();
  const [returnNote, setReturnNote] = useState("");
  const order = orders.find((entry) => entry.id === id);
  const [ref, setRef] = useState(order?.supplierRef ?? "");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const [copied, setCopied] = useState("");
  useTitle(order ? order.number : "Pedido");

  useEffect(() => {
    setRef(order?.supplierRef ?? "");
    setCopied("");
    setError("");
  }, [order?.id, order?.supplierRef]);

  if (!order) {
    return (
      <div className="page">
        <div className="admin-wrap">
          <h1>Ese pedido no está.</h1>
          <Link to="/admin/pedidos">Volver</Link>
        </div>
      </div>
    );
  }

  const current = order;
  const purchases = supplierPurchases(current, suppliers);
  const upcoming = nextStatus(current.status);
  const margin = current.subtotalCents - current.discountCents - current.costCents;

  async function save(status: OrderStatus, supplierRef: string) {
    setPending(true);
    setError("");
    try {
      await updateOrder(current.id, { status, supplierRef });
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "No pude actualizar el pedido.");
    } finally {
      setPending(false);
    }
  }

  async function resolve(decision: "reembolsar" | "rechazar") {
    setPending(true);
    setError("");
    try {
      await resolveReturn(current.id, decision, returnNote);
      setReturnNote("");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "No pude resolver la devolución.");
    } finally {
      setPending(false);
    }
  }

  async function copy(text: string, key: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(key);
    } catch {
      setCopied("");
      setError("No pude copiarlo. Selecciona el texto a mano.");
    }
  }

  return (
    <div className="page">
      <div className="admin-wrap">
        <div className="admin-page-header">
          <div>
            <p className="eyebrow">
              <Link to="/admin/pedidos">Pedidos</Link> · {formatDate(order.createdAt)}
            </p>
            <h1>{order.number}</h1>
          </div>
          <StatusPill status={order.status} />
        </div>
        <p className="muted">{statusMeta[order.status].hint}</p>

        <div className="admin-grid">
          <section className="form-section">
            <h2>Cliente</h2>
            <p>
              {order.customerName}
              <br />
              {order.customerEmail}
              {order.customerPhone ? (
                <>
                  <br />
                  {order.customerPhone}
                </>
              ) : null}
              <br />
              {order.addressLine}
              <br />
              {order.postalCode} {order.city}
              <br />
              {order.country}
            </p>
            <p className="muted">
              Pago: {paymentLabel[order.paymentMethod]}
              {order.paymentRef ? ` (${order.paymentRef})` : ""}
              <br />
              {order.shippingMethod === "recogida" ? "Recogida en tienda" : `Envío: ${order.shippingZone || "—"}`}
            </p>
            {order.notes ? <p>Nota: {order.notes}</p> : null}
          </section>
          <section className="form-section">
            <h2>Resumen</h2>
            <p>
              <span>Piezas</span>
              <span>{euros(order.subtotalCents)}</span>
            </p>
            {order.discountCents > 0 ? (
              <p>
                <span>Descuento ({order.couponCode})</span>
                <span>−{euros(order.discountCents)}</span>
              </p>
            ) : null}
            <p>
              <span>Envío cobrado</span>
              <span>{order.shippingCents === 0 ? "Gratis" : euros(order.shippingCents)}</span>
            </p>
            <p>
              <span>Total cobrado</span>
              <span>{euros(order.totalCents)}</span>
            </p>
            <p>
              <span>Coste proveedor</span>
              <span>{euros(order.costCents)}</span>
            </p>
            <p className="total">
              <span>Margen</span>
              <span>{euros(margin)}</span>
            </p>
          </section>
        </div>

        <section className="form-section">
          <h2>Piezas</h2>
          <div className="admin-table-wrap">
            <table className="admin-table">
              <thead>
                <tr>
                  <th scope="col">Pieza</th>
                  <th scope="col">SKU · Taller</th>
                  <th scope="col">Qty</th>
                  <th scope="col">Precio</th>
                  <th scope="col">Coste</th>
                </tr>
              </thead>
              <tbody>
                {order.items.map((item) => {
                  const supplier = suppliers.find((entry) => entry.id === item.supplierId);
                  return (
                    <tr key={item.id}>
                      <td><strong>{item.name}</strong>{item.variantLabel ? ` · ${item.variantLabel}` : ""}</td>
                      <td>{item.supplierSku} · {supplier?.name ?? "Taller"}</td>
                      <td>{item.qty}</td>
                      <td>{euros(item.unitPriceCents * item.qty)}</td>
                      <td className="muted">{euros(item.unitCostCents * item.qty)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>

        {order.returnRequest ? (
          <section className="form-section">
            <h2>Devolución</h2>
            <p>
              Motivo: {returnReasons[order.returnRequest.reason]} · {formatDate(order.returnRequest.createdAt)}
            </p>
            {order.returnRequest.comment ? <p>«{order.returnRequest.comment}»</p> : null}
            {order.returnRequest.status === "solicitada" ? (
              <>
                <label className="field">
                  <span>Respuesta para el cliente (opcional)</span>
                  <input value={returnNote} maxLength={300} onChange={(event) => setReturnNote(event.target.value)} />
                </label>
                <div className="form-actions">
                  <button className="btn solid" type="button" disabled={pending} onClick={() => void resolve("reembolsar")}>
                    Aceptar y marcar reembolsado
                  </button>
                  <button className="btn danger" type="button" disabled={pending} onClick={() => void resolve("rechazar")}>
                    Rechazar
                  </button>
                </div>
                <p className="muted">
                  Marcar reembolsado no devuelve el dinero: hazlo tú (transferencia, o desde Stripe si pagó con tarjeta).
                </p>
              </>
            ) : (
              <p className="muted">
                {order.returnRequest.status === "reembolsada" ? "Reembolsada" : "Rechazada"}
                {order.returnRequest.note ? ` · ${order.returnRequest.note}` : ""}
              </p>
            )}
          </section>
        ) : null}

        <section className="form-section">
          <h2>Texto para el proveedor</h2>
          <p className="muted">
            {purchases.length === 1
              ? "Sale de un solo taller."
              : `Sale de ${purchases.length} talleres. Manda un mensaje a cada uno.`}
          </p>
          <div className="po-cards">
            {purchases.map((purchase) => (
              <article key={purchase.supplierId} className="form-section">
                <h3>{purchase.supplierName}</h3>
                <pre>{purchase.text}</pre>
                <button className="btn tiny" type="button" onClick={() => void copy(purchase.text, purchase.supplierId)}>
                  {copied === purchase.supplierId ? "Copiado" : "Copiar"}
                </button>
              </article>
            ))}
          </div>
        </section>

        <section className="form-section">
          <h2>Estado</h2>
          <ol className="timeline">
            {statusOrder.map((status) => (
              <li key={status} className={status === order.status ? "on" : ""}>
                <strong>{statusMeta[status].label}</strong>
              </li>
            ))}
          </ol>
          <div className="two">
            <Fieldless label="Referencia del proveedor">
              <input value={ref} onChange={(event) => setRef(event.target.value)} placeholder={order.number} />
            </Fieldless>
          </div>
          {error ? <p className="form-error" role="alert">{error}</p> : null}
          <div className="form-actions">
            {upcoming ? (
              <button
                className="btn solid"
                type="button"
                disabled={pending}
                onClick={() => void save(upcoming, ref || (upcoming === "al_proveedor" ? order.number : ref))}
              >
                {nextStatusLabel[order.status]}
              </button>
            ) : null}
            {order.status !== "cancelado" && order.status !== "entregado" && order.status !== "devolucion" && order.status !== "reembolsado" ? (
              <button className="btn danger" type="button" disabled={pending} onClick={() => void save("cancelado", ref)}>
                Cancelar pedido
              </button>
            ) : null}
            <button className="btn" type="button" disabled={pending} onClick={() => void save(order.status, ref)}>
              Guardar referencia
            </button>
          </div>
          <label className="field">
            <span>Corregir el estado a mano</span>
            <select
              value={order.status}
              onChange={(event) => void save(event.target.value as OrderStatus, ref)}
              disabled={pending}
            >
              {Object.entries(statusMeta).map(([status, meta]) => (
                <option key={status} value={status}>
                  {meta.label}
                </option>
              ))}
            </select>
          </label>
        </section>
      </div>
    </div>
  );
}

function Fieldless({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="field">
      <span>{label}</span>
      {children}
    </label>
  );
}
