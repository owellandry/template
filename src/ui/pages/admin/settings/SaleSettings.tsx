import { useState } from "react";
import { Field } from "@/ui/components/Field";
import { MoneyInput } from "@/ui/components/MoneyInput";
import { CURRENCIES, type Currency } from "@/domain/shared/shop";
import { shopProblem } from "@/domain/setup/setup-config";
import { ActionStatus, useAction } from "./use-action";
import { TokenField, useSetupEditor } from "./use-setup-editor";

/** Moneda y tarifa base de envío (las tarifas por zona están debajo, en «Envíos y pago con tarjeta»). */
export function SaleSettings() {
  const editor = useSetupEditor();
  const action = useAction();
  const [draft, setDraft] = useState(() => ({ ...(editor.config?.shop ?? { currency: "EUR" as Currency, shippingCents: 490, freeShippingFromCents: 5000 }) }));

  if (!editor.config) return <p className="muted">La tienda todavía no está instalada.</p>;

  function save() {
    const problem = shopProblem(draft);
    if (problem) {
      action.fail(problem);
      return;
    }
    void action.run(async () => {
      await editor.save((current) => ({ ...current, shop: draft }));
      return "Moneda y envío base guardados.";
    });
  }

  return (
    <section className="note-card stack">
      <h2>Moneda y envío base</h2>
      <p className="muted">Es la tarifa por defecto y la que usa el servidor al crear el pedido. Cambiar la moneda no convierte los precios ya guardados.</p>
      <div className="two">
        <Field label="Moneda">
          <select value={draft.currency} onChange={(event) => setDraft({ ...draft, currency: event.target.value as Currency })}>
            {CURRENCIES.map((currency) => (
              <option key={currency} value={currency}>{currency}</option>
            ))}
          </select>
        </Field>
        <Field label="Envío base">
          <MoneyInput cents={draft.shippingCents} onChange={(cents) => setDraft((current) => ({ ...current, shippingCents: cents }))} />
        </Field>
      </div>
      <Field label="Envío gratis a partir de">
        <MoneyInput cents={draft.freeShippingFromCents} onChange={(cents) => setDraft((current) => ({ ...current, freeShippingFromCents: cents }))} />
      </Field>
      {editor.needsToken ? <TokenField token={editor.token} onChange={editor.setToken} /> : null}
      <ActionStatus error={action.error} message={action.message} />
      <div className="hero-actions">
        <button className="btn solid" type="button" disabled={action.pending} onClick={save}>
          {action.pending ? "Guardando…" : "Guardar moneda y envío"}
        </button>
      </div>
    </section>
  );
}
