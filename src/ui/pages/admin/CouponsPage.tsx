import { useState, type FormEvent } from "react";
import { Field } from "@/ui/components/Field";
import { MoneyInput } from "@/ui/components/MoneyInput";
import { useShop } from "@/application/shop/shop-context";
import { couponSummary, type CouponInput } from "@/domain/coupon/coupon";
import { euros } from "@/domain/shared/money";
import { formatDate } from "@/domain/shared/text";
import { useTitle } from "@/ui/hooks/use-title";

type Draft = {
  id?: string;
  code: string;
  kind: "percent" | "fixed";
  /** Porcentaje entero, o céntimos si es importe fijo. */
  value: number;
  minSubtotalCents: number;
  /** yyyy-mm-dd o vacío. */
  expires: string;
  maxUses: string;
  active: boolean;
};

const empty: Draft = {
  code: "",
  kind: "percent",
  value: 10,
  minSubtotalCents: 0,
  expires: "",
  maxUses: "",
  active: true,
};

export function CouponsPage() {
  useTitle("Cupones");
  const { coupons, saveCoupon, deleteCoupon } = useShop();
  const [draft, setDraft] = useState<Draft>(empty);
  const [formKey, setFormKey] = useState(0);
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  function edit(id: string) {
    const coupon = coupons.find((entry) => entry.id === id);
    if (!coupon) return;
    setDraft({
      id: coupon.id,
      code: coupon.code,
      kind: coupon.kind,
      value: coupon.value,
      minSubtotalCents: coupon.minSubtotalCents,
      expires: coupon.expiresAt ? coupon.expiresAt.slice(0, 10) : "",
      maxUses: coupon.maxUses === null ? "" : String(coupon.maxUses),
      active: coupon.active,
    });
    setFormKey((key) => key + 1);
    setError("");
  }

  function reset() {
    setDraft(empty);
    setFormKey((key) => key + 1);
    setError("");
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setPending(true);
    setError("");
    try {
      const input: CouponInput = {
        id: draft.id,
        code: draft.code,
        kind: draft.kind,
        value: draft.value,
        minSubtotalCents: draft.minSubtotalCents,
        // Caduca al final del día elegido.
        expiresAt: draft.expires ? `${draft.expires}T23:59:59.999Z` : null,
        maxUses: draft.maxUses.trim() ? Number(draft.maxUses) : null,
        active: draft.active,
      };
      await saveCoupon(input);
      reset();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "No pude guardar el cupón.");
    } finally {
      setPending(false);
    }
  }

  async function onDelete() {
    if (!draft.id) return;
    setPending(true);
    setError("");
    try {
      await deleteCoupon(draft.id);
      reset();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "No pude borrar el cupón.");
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="page">
      <p className="eyebrow">Tienda</p>
      <h1>Cupones</h1>
      <p className="lede">
        El cliente escribe el código en la cesta. El servidor lo comprueba otra vez al crear el pedido.
      </p>
      <div className="split">
        <ul className="admin-cards">
          {coupons.length === 0 ? <li className="muted">Todavía no hay cupones.</li> : null}
          {coupons.map((coupon) => (
            <li key={coupon.id}>
              <button type="button" className="admin-card text" onClick={() => edit(coupon.id)}>
                <div>
                  <h2>{coupon.code}</h2>
                  <p className="muted">
                    {couponSummary(coupon)}
                    {coupon.minSubtotalCents > 0 ? ` · desde ${euros(coupon.minSubtotalCents)}` : ""}
                  </p>
                  <p className="muted">
                    Usos: {coupon.usedCount}
                    {coupon.maxUses !== null ? ` de ${coupon.maxUses}` : ""}
                    {coupon.expiresAt ? ` · caduca el ${formatDate(coupon.expiresAt)}` : ""}
                    {coupon.active ? "" : " · desactivado"}
                  </p>
                </div>
              </button>
            </li>
          ))}
        </ul>
        <form className="note-card stack" key={formKey} onSubmit={(event) => void onSubmit(event)}>
          <h2>{draft.id ? "Editar cupón" : "Nuevo cupón"}</h2>
          <Field label="Código">
            <input
              value={draft.code}
              onChange={(event) => setDraft({ ...draft, code: event.target.value.toUpperCase() })}
              placeholder="BIENVENIDA10"
              required
            />
          </Field>
          <div className="two">
            <Field label="Tipo">
              <select
                value={draft.kind}
                onChange={(event) =>
                  setDraft({
                    ...draft,
                    kind: event.target.value === "fixed" ? "fixed" : "percent",
                    value: event.target.value === "fixed" ? 500 : 10,
                  })
                }
              >
                <option value="percent">Porcentaje</option>
                <option value="fixed">Importe fijo</option>
              </select>
            </Field>
            <Field label={draft.kind === "percent" ? "Porcentaje (1 a 100)" : "Descuento (€)"}>
              {draft.kind === "percent" ? (
                <input
                  type="number"
                  min={1}
                  max={100}
                  value={draft.value}
                  onChange={(event) => setDraft({ ...draft, value: Number(event.target.value) })}
                />
              ) : (
                <MoneyInput cents={draft.value} onChange={(cents) => setDraft({ ...draft, value: cents })} />
              )}
            </Field>
          </div>
          <div className="two">
            <Field label="Compra mínima (€)">
              <MoneyInput
                cents={draft.minSubtotalCents}
                onChange={(cents) => setDraft({ ...draft, minSubtotalCents: cents })}
              />
            </Field>
            <Field label="Usos máximos (vacío = sin límite)">
              <input
                type="number"
                min={1}
                value={draft.maxUses}
                onChange={(event) => setDraft({ ...draft, maxUses: event.target.value })}
              />
            </Field>
          </div>
          <Field label="Caduca el (vacío = no caduca)">
            <input type="date" value={draft.expires} onChange={(event) => setDraft({ ...draft, expires: event.target.value })} />
          </Field>
          <label className="check">
            <input
              type="checkbox"
              checked={draft.active}
              onChange={(event) => setDraft({ ...draft, active: event.target.checked })}
            />
            Activo
          </label>
          {error ? <p className="form-error">{error}</p> : null}
          <div className="hero-actions">
            <button className="btn solid" type="submit" disabled={pending}>
              {pending ? "Guardando…" : "Guardar"}
            </button>
            {draft.id ? (
              <>
                <button className="btn" type="button" onClick={reset}>
                  Nuevo
                </button>
                <button className="btn danger" type="button" disabled={pending} onClick={() => void onDelete()}>
                  Borrar
                </button>
              </>
            ) : null}
          </div>
        </form>
      </div>
    </div>
  );
}
