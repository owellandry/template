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
import type { OrderEvent, OrderPatch, OrderStatus } from "@/domain/order/order";
import { buildTimeline, canCancel, canRefund, requireReason } from "@/domain/order/order-rules";
import { returnReasons } from "@/domain/order/returns";

export function OrderPage() {
  const { id } = useParams();
  const { orders, suppliers, updateOrder, resolveReturn, orderEvents, sendToSupplier, resendCustomerEmail } = useShop();
  const [returnNote, setReturnNote] = useState("");
  const order = orders.find((entry) => entry.id === id);
  const [ref, setRef] = useState(order?.supplierRef ?? "");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const [copied, setCopied] = useState("");
  const [events, setEvents] = useState<OrderEvent[]>([]);
  const [reason, setReason] = useState("");
  const [tracking, setTracking] = useState({ number: "", carrier: "", url: "" });
  const [info, setInfo] = useState("");
  const [mailEvent, setMailEvent] = useState("pedido_enviado");
  useTitle(order ? order.number : "Pedido");

  useEffect(() => {
    if (!order) return;
    let live = true;
    void orderEvents(order.id).then(
      (list) => live && setEvents(list),
      () => live && setEvents([]),
    );
    return () => {
      live = false;
    };
  }, [order?.id, order?.status, orderEvents]);

  useEffect(() => {
    setTracking({
      number: order?.trackingNumber ?? "",
      carrier: order?.trackingCarrier ?? "",
      url: order?.trackingUrl ?? "",
    });
  }, [order?.id, order?.trackingNumber, order?.trackingCarrier, order?.trackingUrl]);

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

  async function save(status: OrderStatus, supplierRef: string, extra: Partial<OrderPatch> = {}) {
    setPending(true);
    setError("");
    setInfo("");
    try {
      await updateOrder(current.id, { status, supplierRef, ...extra });
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "No pude actualizar el pedido.");
    } finally {
      setPending(false);
    }
  }

  /** Cancelar o reembolsar: el motivo es obligatorio y queda en el historial. */
  async function closeWith(status: "cancelado" | "reembolsado") {
    try {
      const note = requireReason(reason);
      await save(status, ref, { note });
      setReason("");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "No pude completarlo.");
    }
  }

  async function sendSupplier(supplierId: string) {
    setPending(true);
    setError("");
    setInfo("");
    try {
      const result = await sendToSupplier(current.id, supplierId);
      setInfo(result.simulated ? "Demo: el email al taller se ha simulado y la fecha de envío queda anotada." : "Pedido enviado al taller por email.");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "No pude enviar el email al taller.");
    } finally {
      setPending(false);
    }
  }

  async function resendCustomer() {
    setPending(true);
    setError("");
    setInfo("");
    try {
      const result = await resendCustomerEmail(current.id, mailEvent);
      setInfo(result.simulated ? "Demo: el email al cliente se ha simulado." : `Email reenviado a ${current.customerEmail}.`);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "No pude reenviar el email.");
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
        <div className="form-actions">
          <Link className="btn tiny" to={`/admin/pedidos/${order.id}/albaran`}>
            Albarán
          </Link>
          <Link className="btn tiny" to={`/admin/pedidos/${order.id}/factura`}>
            Factura
          </Link>
        </div>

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
          {order.supplierSentAt ? <p className="muted">Enviado al taller el {formatDate(order.supplierSentAt)}.</p> : null}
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
                </button>{" "}
                <button
                  className="btn tiny solid"
                  type="button"
                  disabled={pending || !purchase.contactEmail}
                  onClick={() => void sendSupplier(purchase.supplierId)}
                >
                  Enviar al taller por email
                </button>
              </article>
            ))}
          </div>
        </section>

        <section className="form-section">
          <h2>Seguimiento del envío</h2>
          <div className="two">
            <Fieldless label="Transportista">
              <input value={tracking.carrier} maxLength={60} onChange={(event) => setTracking({ ...tracking, carrier: event.target.value })} placeholder="Correos, SEUR…" />
            </Fieldless>
            <Fieldless label="Número de seguimiento">
              <input value={tracking.number} maxLength={60} onChange={(event) => setTracking({ ...tracking, number: event.target.value })} />
            </Fieldless>
          </div>
          <Fieldless label="Enlace de seguimiento (opcional)">
            <input type="url" value={tracking.url} maxLength={300} onChange={(event) => setTracking({ ...tracking, url: event.target.value })} placeholder="https://" />
          </Fieldless>
          <div className="form-actions">
            <button
              className="btn"
              type="button"
              disabled={pending}
              onClick={() =>
                void save(order.status, ref, {
                  trackingNumber: tracking.number,
                  trackingCarrier: tracking.carrier,
                  trackingUrl: tracking.url,
                })
              }
            >
              Guardar seguimiento
            </button>
          </div>
          <p className="muted">El email de «pedido enviado» lleva este número y enlace.</p>
          <div className="form-actions">
            <label className="field inline">
              <span>Reenviar email al cliente</span>
              <select value={mailEvent} onChange={(event) => setMailEvent(event.target.value)}>
                <option value="pedido_confirmado">Pedido confirmado</option>
                <option value="pago_recibido">Pago recibido</option>
                <option value="pedido_enviado">Pedido enviado</option>
                <option value="pedido_entregado">Pedido entregado</option>
                <option value="devolucion_recibida">Devolución recibida</option>
                <option value="recordatorio_pago">Recordatorio de pago</option>
              </select>
            </label>
            <button className="btn tiny" type="button" disabled={pending} onClick={() => void resendCustomer()}>
              Reenviar
            </button>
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
          {info ? <p className="banner" role="status">{info}</p> : null}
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
            <button className="btn" type="button" disabled={pending} onClick={() => void save(order.status, ref)}>
              Guardar referencia
            </button>
          </div>
          <label className="field">
            <span>Corregir el estado a mano</span>
            <select
              value={order.status}
              onChange={(event) => void save(event.target.value as OrderStatus, ref, { note: reason })}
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

        {canCancel(order.status) || canRefund(order) ? (
          <section className="form-section">
            <h2>Cancelar o reembolsar</h2>
            <label className="field">
              <span>Motivo (obligatorio, queda en el historial)</span>
              <input value={reason} maxLength={300} onChange={(event) => setReason(event.target.value)} />
            </label>
            <div className="form-actions">
              {canCancel(order.status) ? (
                <button className="btn danger" type="button" disabled={pending} onClick={() => void closeWith("cancelado")}>
                  Cancelar pedido
                </button>
              ) : null}
              {canRefund(order) ? (
                <button className="btn danger" type="button" disabled={pending} onClick={() => void closeWith("reembolsado")}>
                  Marcar reembolsado
                </button>
              ) : null}
            </div>
            <p className="muted">
              Cancelar devuelve el stock y el uso del cupón. Marcar reembolsado no devuelve el dinero: hazlo tú (transferencia, o desde Stripe si pagó con tarjeta).
            </p>
          </section>
        ) : null}

        <section className="form-section">
          <h2>Historial</h2>
          <ol className="history">
            {buildTimeline(order, events).map((entry) => (
              <li key={entry.id}>
                <strong>{statusMeta[entry.status].label}</strong>
                {entry.from ? <span className="muted"> (antes: {statusMeta[entry.from].label})</span> : null}
                <br />
                <span className="muted">
                  {new Date(entry.at).toLocaleString("es-ES")} · {entry.actor || "sistema"}
                </span>
                {entry.note ? <p>«{entry.note}»</p> : null}
              </li>
            ))}
          </ol>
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
