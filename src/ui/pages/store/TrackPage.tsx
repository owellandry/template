import { useState, type FormEvent } from "react";
import { Field } from "@/ui/components/Field";
import { StatusPill } from "@/ui/components/visuals";
import { statusOrder } from "@/ui/labels";
import { canRequestReturn, returnReasons } from "@/domain/order/returns";
import { t } from "@/ui/i18n/i18n";
import { returnReasonLabel, statusHint, statusLabel } from "@/ui/i18n/store-labels";
import type { ReturnReason } from "@/domain/order/order";
import { useShop } from "@/application/shop/shop-context";
import { euros } from "@/domain/shared/money";
import { formatDate } from "@/domain/shared/text";
import { useTitle } from "@/ui/hooks/use-title";
import type { PublicOrder } from "@/domain/order/order";

export function TrackPage() {
  useTitle(t("track.title"));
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
      setReturnError(caught instanceof Error ? caught.message : t("track.returnError"));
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
      if (!found) setError(t("track.notFound"));
      else setOrder(found);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : t("track.searchError"));
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="wrap page narrow">
      <p className="eyebrow">{t("track.title")}</p>
      <h1>{t("track.heading")}</h1>
      <form className="stack" aria-busy={pending} onSubmit={(event) => void onSubmit(event)}>
        <Field label={t("track.number")}>
          <input
            value={number}
            onChange={(event) => setNumber(event.target.value)}
            placeholder="CL-2612-1004"
            autoComplete="off"
            required
          />
        </Field>
        <Field label={t("track.email")}>
          <input type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} required />
        </Field>
        {error ? <p className="form-error" role="alert">{error}</p> : null}
        <button className="btn solid" type="submit" disabled={pending}>
          {pending ? t("track.searching") : t("track.search")}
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
            <p>{t("track.cancelled")}</p>
          ) : order.status === "devolucion" || order.status === "reembolsado" ? null : (
            <ol className="timeline">
              {statusOrder.map((status) => (
                <li key={status} className={status === order.status ? "on" : ""}>
                  <strong>{statusLabel(status)}</strong>
                  <span>{statusHint(status)}</span>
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
              <h3>{t("track.return")}</h3>
              <p>
                {t("track.reason", { reason: returnReasonLabel(order.returnRequest.reason) })} ·{" "}
                {order.returnRequest.status === "solicitada"
                  ? t("track.returnRequested")
                  : order.returnRequest.status === "reembolsada"
                    ? t("track.returnRefunded")
                    : t("track.returnRejected")}
              </p>
              {order.returnRequest.note ? <p>{order.returnRequest.note}</p> : null}
            </div>
          ) : canRequestReturn(order.status) ? (
            returning ? (
              <form className="stack" onSubmit={(event) => void onReturn(event)}>
                <Field label={t("track.reasonLabel")}>
                  <select value={reason} onChange={(event) => setReason(event.target.value as ReturnReason)}>
                    {Object.keys(returnReasons).map((key) => (
                      <option key={key} value={key}>
                        {returnReasonLabel(key as ReturnReason)}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label={t("track.moreInfo")}>
                  <textarea value={comment} maxLength={500} onChange={(event) => setComment(event.target.value)} />
                </Field>
                {returnError ? (
                  <p className="form-error" role="alert">
                    {returnError}
                  </p>
                ) : null}
                <div className="hero-actions">
                  <button className="btn solid" type="submit" disabled={pending}>
                    {pending ? t("track.returnSending") : t("track.returnSubmit")}
                  </button>
                  <button className="btn" type="button" onClick={() => setReturning(false)}>
                    {t("track.cancel")}
                  </button>
                </div>
              </form>
            ) : (
              <button className="btn" type="button" onClick={() => setReturning(true)}>
                {t("track.returnStart")}
              </button>
            )
          ) : null}
        </article>
      ) : null}
      </div>
    </div>
  );
}
