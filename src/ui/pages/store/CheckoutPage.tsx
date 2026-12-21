import { useEffect, useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Field } from "@/ui/components/Field";
import { quote } from "@/domain/pricing/pricing";
import { useCustomer } from "@/application/customer/customer-context";
import { useShop } from "@/application/shop/shop-context";
import { checkoutPrefill, defaultAddress } from "@/domain/customer/customer";
import { t } from "@/ui/i18n/i18n";
import { LAST_ORDER_KEY } from "@/infrastructure/storage-keys";
import { euros } from "@/domain/shared/money";
import { useTitle } from "@/ui/hooks/use-title";
import { enabledPaymentMethods } from "@/domain/checkout/payment-methods";
import { payments } from "@/domain/shared/shop";
import type { PaymentMethod } from "@/domain/checkout/checkout";
import { couponSummary } from "@/domain/coupon/coupon";
import { variantLabel } from "@/domain/product/stock";

export function CheckoutPage() {
  useTitle("Pago");
  const navigate = useNavigate();
  const { products, cart, placeOrder, settings, coupon, payment } = useShop();
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const [cardReady, setCardReady] = useState(false);
  const [pickup, setPickup] = useState(false);
  const cardWanted = settings.cardEnabled;
  useEffect(() => {
    let live = true;
    if (!cardWanted) {
      setCardReady(false);
      return;
    }
    void payment.isAvailable().then((ok) => {
      if (live) setCardReady(ok);
    });
    return () => {
      live = false;
    };
  }, [cardWanted, payment]);
  const methods = enabledPaymentMethods(payments, { cardEnabled: cardWanted && cardReady });
  const canPickup = settings.shipping.pickupEnabled;
  const [chosen, setChosen] = useState<PaymentMethod | null>(null);
  const paymentMethod: PaymentMethod | null =
    chosen && methods.includes(chosen) ? chosen : (methods[0] ?? null);
  const { session, addresses } = useCustomer();
  const [prefilled, setPrefilled] = useState(false);
  const [form, setForm] = useState({
    customerName: "",
    customerEmail: "",
    customerPhone: "",
    addressLine: "",
    city: "",
    postalCode: "",
    country: "España",
    notes: "",
  });

  // Con sesión, se precarga el pago con los datos de la cuenta (una sola vez: lo que el cliente edite no se pisa).
  useEffect(() => {
    if (!session || prefilled) return;
    setPrefilled(true);
    setForm((current) => ({ ...current, ...checkoutPrefill(session, defaultAddress(addresses)) }));
  }, [session, addresses, prefilled]);

  function fillFromAddress(id: string) {
    const address = addresses.find((entry) => entry.id === id);
    if (!session || !address) return;
    setForm((current) => ({ ...current, ...checkoutPrefill(session, address) }));
  }

  if (cart.length === 0) {
    return (
      <div className="wrap page narrow">
        <h1>No hay nada que pagar.</h1>
        <Link to="/catalogo">Volver al catálogo</Link>
      </div>
    );
  }

  let priced: ReturnType<typeof quote>;
  let shippingError = "";
  try {
    // Primero la cesta sola, para saber si hay algo que revisar (stock, cupón...).
    priced = quote(products, cart, undefined, { shipping: settings.shipping, coupon });
  } catch (caught) {
    return (
      <div className="wrap page narrow">
        <h1>Hay que revisar la cesta.</h1>
        <p>{caught instanceof Error ? caught.message : "No pude calcular el pedido."}</p>
        <Link to="/cesta">Volver a la cesta</Link>
      </div>
    );
  }
  try {
    priced = quote(products, cart, undefined, {
      shipping: settings.shipping,
      coupon,
      pickup: pickup && canPickup,
      destination: { country: form.country, postalCode: form.postalCode },
    });
  } catch (caught) {
    shippingError = caught instanceof Error ? caught.message : "No puedo calcular el envío.";
  }
  const collecting = pickup && canPickup;

  function update(key: keyof typeof form, value: string) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    if (!paymentMethod) {
      setError("La tienda no tiene ningún método de pago activo.");
      return;
    }
    setPending(true);
    setError("");
    try {
      const order = await placeOrder({ ...form, paymentMethod, pickup: collecting });
      sessionStorage.setItem(LAST_ORDER_KEY, JSON.stringify(order));
      if (paymentMethod === "tarjeta") {
        const base = `${window.location.origin}/gracias/${order.number}`;
        try {
          const session = await payment.createCheckoutSession({
            orderNumber: order.number,
            email: order.customerEmail,
            successUrl: `${base}?pago=ok`,
            cancelUrl: `${base}?pago=cancelado`,
          });
          window.location.assign(session.url);
          return;
        } catch (caught) {
          // El pedido ya existe: se va a la página del pedido, donde se puede reintentar el pago.
          const message = caught instanceof Error ? caught.message : "No pude abrir el pago con tarjeta.";
          navigate(`/gracias/${order.number}`, { state: { order, paymentError: message } });
          return;
        }
      }
      navigate(`/gracias/${order.number}`, { state: { order } });
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "No pude guardar el pedido.");
      setPending(false);
    }
  }

  return (
    <div className="wrap page">
      <div className="section-head">
        <div>
          <p className="eyebrow">Pago</p>
          <h1>Dónde lo mandamos</h1>
        </div>
      </div>
      <form className="checkout-grid" onSubmit={(event) => void onSubmit(event)}>
        <div className="stack">
          {canPickup ? (
            <fieldset className="choices">
              <legend>Cómo lo recibes</legend>
              <label className={!collecting ? "on" : ""}>
                <input type="radio" name="entrega" checked={!collecting} onChange={() => setPickup(false)} />
                <span>
                  <strong>Envío a casa</strong>
                  <small>Según tu código postal y tu país.</small>
                </span>
              </label>
              <label className={collecting ? "on" : ""}>
                <input type="radio" name="entrega" checked={collecting} onChange={() => setPickup(true)} />
                <span>
                  <strong>{settings.shipping.pickupLabel}</strong>
                  <small>Sin gastos de envío. Te avisamos cuando esté listo.</small>
                </span>
              </label>
            </fieldset>
          ) : null}
          {session ? (
            <>
              <p className="muted" role="status">
                {t("checkout.account.prefilled")}
              </p>
              {addresses.length > 1 ? (
                <Field label={t("checkout.account.address")}>
                  <select defaultValue={defaultAddress(addresses)?.id} onChange={(event) => fillFromAddress(event.target.value)}>
                    {addresses.map((address) => (
                      <option key={address.id} value={address.id}>
                        {address.label} · {address.addressLine}
                      </option>
                    ))}
                  </select>
                </Field>
              ) : null}
            </>
          ) : (
            <p className="muted">
              {t("checkout.account.hint")} <Link to="/cuenta/entrar">{t("account.login.submit")}</Link>
            </p>
          )}
          <Field label="Nombre de quien recibe">
            <input value={form.customerName} onChange={(event) => update("customerName", event.target.value)} required />
          </Field>
          <div className="two">
            <Field label="Correo">
              <input
                type="email"
                value={form.customerEmail}
                onChange={(event) => update("customerEmail", event.target.value)}
                required
              />
            </Field>
            <Field label="Teléfono, si quieres">
              <input value={form.customerPhone} onChange={(event) => update("customerPhone", event.target.value)} />
            </Field>
          </div>
          <Field label="Dirección">
            <input value={form.addressLine} onChange={(event) => update("addressLine", event.target.value)} required={!collecting} />
          </Field>
          <div className="two">
            <Field label="Código postal">
              <input value={form.postalCode} onChange={(event) => update("postalCode", event.target.value)} required={!collecting} />
            </Field>
            <Field label="Ciudad">
              <input value={form.city} onChange={(event) => update("city", event.target.value)} required={!collecting} />
            </Field>
          </div>
          <Field label="País">
            <input value={form.country} onChange={(event) => update("country", event.target.value)} required />
          </Field>
          <Field label="Nota para el pedido">
            <textarea value={form.notes} onChange={(event) => update("notes", event.target.value)} />
          </Field>
          <fieldset className="choices">
            <legend>Cómo pagas</legend>
            {methods.includes("transferencia") ? (
              <label className={paymentMethod === "transferencia" ? "on" : ""}>
                <input
                  type="radio"
                  name="pago"
                  checked={paymentMethod === "transferencia"}
                  onChange={() => setChosen("transferencia")}
                />
                <span>
                  <strong>Transferencia</strong>
                  <small>Te dejamos el importe y el número de pedido. El taller no envía hasta que entra el pago.</small>
                </span>
              </label>
            ) : null}
            {methods.includes("contra_entrega") ? (
              <label className={paymentMethod === "contra_entrega" ? "on" : ""}>
                <input
                  type="radio"
                  name="pago"
                  checked={paymentMethod === "contra_entrega"}
                  onChange={() => setChosen("contra_entrega")}
                />
                <span>
                  <strong>Contra entrega</strong>
                  <small>Pagas al recibir. Confirma que el taller acepta este modo antes de usarlo de verdad.</small>
                </span>
              </label>
            ) : null}
            {methods.includes("tarjeta") ? (
              <label className={paymentMethod === "tarjeta" ? "on" : ""}>
                <input
                  type="radio"
                  name="pago"
                  checked={paymentMethod === "tarjeta"}
                  onChange={() => setChosen("tarjeta")}
                />
                <span>
                  <strong>Tarjeta</strong>
                  <small>Pagas ahora en la página segura de Stripe. Nosotros no vemos los datos de la tarjeta.</small>
                </span>
              </label>
            ) : null}
          </fieldset>
          {shippingError ? (
            <p className="form-error" role="alert">
              {shippingError}
            </p>
          ) : null}
          {error ? <p className="form-error">{error}</p> : null}
          <button className="btn solid w-full" type="submit" disabled={pending || !paymentMethod || !!shippingError}>
            {pending
              ? "Guardando…"
              : paymentMethod === "tarjeta"
                ? `Pagar con tarjeta · ${euros(priced.totalCents)}`
                : `Confirmar pedido · ${euros(priced.totalCents)}`}
          </button>
        </div>
        <aside className="summary">
          <h2>Resumen</h2>
          <ul>
            {priced.lines.map((line) => (
              <li key={`${line.product.id}:${line.variant?.id ?? ""}`}>
                <span>
                  {line.product.name}
                  {line.variant ? ` (${variantLabel(line.variant)})` : ""} × {line.qty}
                </span>
                <span>{euros(line.lineTotalCents)}</span>
              </li>
            ))}
          </ul>
          {priced.discountCents > 0 && priced.coupon ? (
            <p>
              <span>
                Cupón {priced.coupon.code} ({couponSummary(priced.coupon)})
              </span>
              <span>−{euros(priced.discountCents)}</span>
            </p>
          ) : null}
          <p>
            <span>Envío · {priced.shippingLabel}</span>
            <span>{priced.shippingCents === 0 ? "Gratis" : euros(priced.shippingCents)}</span>
          </p>
          <p className="total">
            <span>Total</span>
            <span>{euros(priced.totalCents)}</span>
          </p>
          <p className="muted" style={{ fontSize: "0.88rem", marginTop: "1rem" }}>
            El precio se calcula en el servidor. El coste del proveedor no se muestra al cliente.
          </p>
        </aside>
      </form>
    </div>
  );
}
