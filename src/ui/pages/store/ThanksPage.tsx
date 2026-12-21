import { useEffect, useRef, useState } from "react";
import { Link, useLocation, useParams, useSearchParams } from "react-router-dom";
import { useShop } from "@/application/shop/shop-context";
import { brand } from "@/domain/shared/brand";
import { t } from "@/ui/i18n/i18n";
import { paymentName, statusLabel } from "@/ui/i18n/store-labels";
import { LAST_ORDER_KEY } from "@/infrastructure/storage-keys";
import { euros } from "@/domain/shared/money";
import { useTitle } from "@/ui/hooks/use-title";
import type { Order } from "@/domain/order/order";

function readStored(number: string | undefined): Order | null {
  if (!number) return null;
  const fromState = (history.state as { usr?: { order?: Order } } | null)?.usr?.order;
  if (fromState?.number === number) return fromState;
  try {
    const raw = sessionStorage.getItem(LAST_ORDER_KEY);
    if (!raw) return null;
    const order = JSON.parse(raw) as Order;
    return order.number === number ? order : null;
  } catch {
    return null;
  }
}

export function ThanksPage() {
  const { number } = useParams();
  const location = useLocation();
  const { payment } = useShop();
  const [search] = useSearchParams();
  const stateOrder = (location.state as { order?: Order } | null)?.order;
  const initialPaymentError = (location.state as { paymentError?: string } | null)?.paymentError ?? "";
  const [paymentError, setPaymentError] = useState(initialPaymentError);
  const [retrying, setRetrying] = useState(false);
  const cancelled = search.get("pago") === "cancelado";
  const [order] = useState<Order | null>(() =>
    stateOrder && stateOrder.number === number ? stateOrder : readStored(number),
  );
  useTitle(t("thanks.title"));
  // Al llegar se mueve el foco al título: el lector de pantalla anuncia el resultado del pedido.
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    heading.current?.focus();
  }, [order, number]);

  async function retryCard() {
    if (!order) return;
    setRetrying(true);
    setPaymentError("");
    try {
      const base = `${window.location.origin}/gracias/${order.number}`;
      const session = await payment.createCheckoutSession({
        orderNumber: order.number,
        email: order.customerEmail,
        successUrl: `${base}?pago=ok`,
        cancelUrl: `${base}?pago=cancelado`,
      });
      window.location.assign(session.url);
    } catch (caught) {
      setPaymentError(caught instanceof Error ? caught.message : t("checkout.cardError"));
      setRetrying(false);
    }
  }

  if (!order) {
    return (
      <div className="wrap page narrow">
        <h1 ref={heading} tabIndex={-1}>
          {t("thanks.order", { number: number ?? "" })}
        </h1>
        <p>{t("thanks.notFound")}</p>
        <Link to="/seguimiento">{t("thanks.trackOrder")}</Link>
      </div>
    );
  }

  return (
    <div className="wrap page narrow">
      <p className="eyebrow">{t("thanks.title")}</p>
      <h1 ref={heading} tabIndex={-1}>
        {order.number}
      </h1>
      <p className="lede">
        {t("thanks.lede", { name: order.customerName, city: order.city, status: statusLabel(order.status) })}
      </p>
      <div className="summary">
        <p>
          <span>{t("thanks.payment")}</span>
          <span>{paymentName(order.paymentMethod)}</span>
        </p>
        {order.discountCents > 0 ? (
          <p>
            <span>{t("thanks.discount", { code: order.couponCode })}</span>
            <span>−{euros(order.discountCents)}</span>
          </p>
        ) : null}
        <p>
          <span>{order.shippingMethod === "recogida" ? t("thanks.pickup") : t("common.shipping")}</span>
          <span>{order.shippingCents === 0 ? t("common.free") : euros(order.shippingCents)}</span>
        </p>
        <p>
          <span>{t("common.total")}</span>
          <span>{euros(order.totalCents)}</span>
        </p>
        <ul>
          {order.items.map((item) => (
            <li key={item.id}>
              <span>
                {item.name}
                {item.variantLabel ? ` (${item.variantLabel})` : ""} × {item.qty}
              </span>
            </li>
          ))}
        </ul>
      </div>
      {order.paymentMethod === "transferencia" ? (
        <div className="note-card">
          <h2>{t("thanks.transfer")}</h2>
          <p>
            {t("thanks.holder", { holder: brand.bankHolder })}
            <br />
            {t("thanks.iban", { iban: brand.bankIban })}
            <br />
            {t("thanks.concept", { number: order.number })}
            <br />
            {t("thanks.amount", { amount: euros(order.totalCents) })}
          </p>
          <p className="muted">{t("thanks.transferNote")}</p>
        </div>
      ) : order.paymentMethod === "tarjeta" ? (
        <div className="note-card">
          <h2>{t("thanks.cardTitle")}</h2>
          {search.get("pago") === "ok" ? (
            <p role="status">{t("thanks.cardPaid")}</p>
          ) : (
            <>
              <p>
                {cancelled ? t("thanks.cardCancelled") : t("thanks.cardPending")}
              </p>
              {paymentError ? (
                <p className="form-error" role="alert">
                  {paymentError}
                </p>
              ) : null}
              <button className="btn solid" type="button" disabled={retrying} onClick={() => void retryCard()}>
                {retrying ? t("thanks.opening") : t("thanks.payAmount", { amount: euros(order.totalCents) })}
              </button>
            </>
          )}
        </div>
      ) : (
        <div className="note-card">
          <h2>{t("thanks.codTitle")}</h2>
          <p>{t("thanks.codText", { amount: euros(order.totalCents) })}</p>
        </div>
      )}
      <p>
        <Link to="/seguimiento">{t("thanks.later")}</Link>
      </p>
    </div>
  );
}
