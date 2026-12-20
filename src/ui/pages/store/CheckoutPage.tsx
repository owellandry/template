import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Field } from "@/ui/components/Field";
import { quote } from "@/domain/pricing/pricing";
import { useShop } from "@/application/shop/shop-context";
import { LAST_ORDER_KEY } from "@/infrastructure/storage-keys";
import { euros } from "@/domain/shared/money";
import { useTitle } from "@/ui/hooks/use-title";
import { enabledPaymentMethods } from "@/domain/checkout/payment-methods";
import { payments } from "@/domain/shared/shop";
import type { PaymentMethod } from "@/domain/checkout/checkout";

export function CheckoutPage() {
  useTitle("Pago");
  const navigate = useNavigate();
  const { products, cart, placeOrder } = useShop();
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const methods = enabledPaymentMethods(payments);
  const [chosen, setChosen] = useState<PaymentMethod | null>(null);
  const paymentMethod: PaymentMethod | null =
    chosen && methods.includes(chosen) ? chosen : (methods[0] ?? null);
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

  if (cart.length === 0) {
    return (
      <div className="wrap page narrow">
        <h1>No hay nada que pagar.</h1>
        <Link to="/catalogo">Volver al catálogo</Link>
      </div>
    );
  }

  let priced: ReturnType<typeof quote> | null = null;
  try {
    priced = quote(products, cart);
  } catch (caught) {
    return (
      <div className="wrap page narrow">
        <h1>Hay que revisar la cesta.</h1>
        <p>{caught instanceof Error ? caught.message : "No pude calcular el pedido."}</p>
        <Link to="/cesta">Volver a la cesta</Link>
      </div>
    );
  }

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
      const order = await placeOrder({ ...form, paymentMethod });
      sessionStorage.setItem(LAST_ORDER_KEY, JSON.stringify(order));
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
            <input value={form.addressLine} onChange={(event) => update("addressLine", event.target.value)} required />
          </Field>
          <div className="two">
            <Field label="Código postal">
              <input value={form.postalCode} onChange={(event) => update("postalCode", event.target.value)} required />
            </Field>
            <Field label="Ciudad">
              <input value={form.city} onChange={(event) => update("city", event.target.value)} required />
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
          </fieldset>
          {error ? <p className="form-error">{error}</p> : null}
          <button className="btn solid w-full" type="submit" disabled={pending || !paymentMethod}>
            {pending ? "Guardando…" : `Confirmar pedido · ${euros(priced.totalCents)}`}
          </button>
        </div>
        <aside className="summary">
          <h2>Resumen</h2>
          <ul>
            {priced.lines.map((line) => (
              <li key={line.product.id}>
                <span>{line.product.name} × {line.qty}</span>
                <span>{euros(line.lineTotalCents)}</span>
              </li>
            ))}
          </ul>
          <p>
            <span>Envío</span>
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
