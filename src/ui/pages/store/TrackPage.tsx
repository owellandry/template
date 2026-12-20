import { useState, type FormEvent } from "react";
import { Field } from "@/ui/components/Field";
import { StatusPill } from "@/ui/components/visuals";
import { statusMeta, statusOrder } from "@/ui/labels";
import { canRequestReturn, returnReasons } from "@/domain/order/returns";
import type { ReturnReason } from "@/domain/order/order";
import { useShop } from "@/application/shop/shop-context";
import { euros } from "@/domain/shared/money";
import { formatDate } from "@/domain/shared/text";
import { useTitle } from "@/ui/hooks/use-title";
import type { PublicOrder } from "@/domain/order/order";

export function TrackPage() {
  useTitle("Seguimiento");
  const { lookupOrder, requestReturn } = useShop();
  const [number, setNumber] = useState("");
  const [email, setEmail] = useState("");
  const [order, setOrder] = useState<PublicOrder | null>(null);
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const [returning, setReturning] = useState(false);
  const [reason, setReason] = useState<ReturnReason>("no_es_lo_esperado");
  const [comment, setComment] = useState("");
  const [returnError, setReturnError] = useState("");

  async function onReturn(event: FormEvent) {
    event.preventDefault();
    if (!order) return;
    setPending(true);
    setReturnError("");
    try {
      await requestReturn(order.number, email, { reason, comment });
      const fresh = await lookupOrder(order.number, email);
      if (fresh) setOrder(fresh);
      setReturning(false);
    } catch (caught) {
      setReturnError(caught instanceof Error ? caught.message : "No pude pedir la devolución.");
    } finally {
      setPending(false);
    }
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setPending(true);
    setError("");
    setOrder(null);
    try {
      const found = await lookupOrder(number, email);
      if (!found) setError("No encuentro un pedido con esos datos.");
      else setOrder(found);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "No pude buscar el pedido.");
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="wrap page narrow">
      <p className="eyebrow">Seguimiento</p>
      <h1>¿Dónde va tu pedido?</h1>
      <form className="stack" aria-busy={pending} onSubmit={(event) => void onSubmit(event)}>
        <Field label="Número de pedido">
          <input value={number} onChange={(event) => setNumber(event.target.value)} placeholder="CL-2612-1004" required />
        </Field>
        <Field label="Correo que pusiste al comprar">
          <input type="email" value={email} onChange={(event) => setEmail(event.target.value)} required />
        </Field>
        {error ? <p className="form-error" role="alert">{error}</p> : null}
        <button className="btn solid" type="submit" disabled={pending}>
          {pending ? "Buscando…" : "Buscar"}
        </button>
      </form>
      <div aria-live="polite">
      {order ? (
        <article className="note-card">
          <div className="section-head">
            <h2>{order.number}</h2>
            <StatusPill status={order.status} />
          </div>
          <p className="muted">
            {formatDate(order.createdAt)} · {order.city} · {euros(order.totalCents)}
          </p>
          {order.status === "cancelado" ? (
            <p>Este pedido está cancelado.</p>
          ) : order.status === "devolucion" || order.status === "reembolsado" ? null : (
            <ol className="timeline">
              {statusOrder.map((status) => (
                <li key={status} className={status === order.status ? "on" : ""}>
                  <strong>{statusMeta[status].label}</strong>
                  <span>{statusMeta[status].hint}</span>
                </li>
              ))}
            </ol>
          )}
          <ul>
            {order.items.map((item) => (
              <li key={`${item.name}-${item.qty}`}>
                {item.name} × {item.qty}
              </li>
            ))}
          </ul>
          {order.returnRequest ? (
            <div className="note-card">
              <h3>Devolución</h3>
              <p>
                Motivo: {returnReasons[order.returnRequest.reason]} ·{" "}
                {order.returnRequest.status === "solicitada"
                  ? "Pedida, la estamos revisando."
                  : order.returnRequest.status === "reembolsada"
                    ? "Aceptada y reembolsada."
                    : "Rechazada."}
              </p>
              {order.returnRequest.note ? <p>{order.returnRequest.note}</p> : null}
            </div>
          ) : canRequestReturn(order.status) ? (
            returning ? (
              <form className="stack" onSubmit={(event) => void onReturn(event)}>
                <Field label="Motivo">
                  <select value={reason} onChange={(event) => setReason(event.target.value as ReturnReason)}>
                    {Object.entries(returnReasons).map(([key, label]) => (
                      <option key={key} value={key}>
                        {label}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="Cuéntanos más, si quieres">
                  <textarea value={comment} maxLength={500} onChange={(event) => setComment(event.target.value)} />
                </Field>
                {returnError ? <p className="form-error">{returnError}</p> : null}
                <div className="hero-actions">
                  <button className="btn solid" type="submit" disabled={pending}>
                    {pending ? "Enviando…" : "Pedir la devolución"}
                  </button>
                  <button className="btn" type="button" onClick={() => setReturning(false)}>
                    Cancelar
                  </button>
                </div>
              </form>
            ) : (
              <button className="btn" type="button" onClick={() => setReturning(true)}>
                Quiero devolver este pedido
              </button>
            )
          ) : null}
        </article>
      ) : null}
      </div>
    </div>
  );
}
