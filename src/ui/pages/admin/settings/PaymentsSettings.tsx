import { useState } from "react";
import { Field } from "@/ui/components/Field";
import { useShop } from "@/application/shop/shop-context";
import { paymentsProblem } from "@/domain/setup/setup-config";
import { ActionStatus, useAction } from "./use-action";
import { TokenField, useSetupEditor } from "./use-setup-editor";

/** Transferencia, contra entrega (con IBAN validado) y tarjeta. */
export function PaymentsSettings() {
  const editor = useSetupEditor();
  const { settings, saveSettings } = useShop();
  const action = useAction();
  const [transfer, setTransfer] = useState(editor.config?.payments.transferEnabled ?? true);
  const [cod, setCod] = useState(editor.config?.payments.cashOnDeliveryEnabled ?? true);
  const [holder, setHolder] = useState(editor.config?.brand.bankHolder ?? "");
  const [iban, setIban] = useState(editor.config?.brand.bankIban ?? "");
  const [card, setCard] = useState(settings.cardEnabled);

  if (!editor.config) return <p className="muted">La tienda todavía no está instalada.</p>;

  function save() {
    const payments = { transferEnabled: transfer, cashOnDeliveryEnabled: cod };
    const problem = paymentsProblem(payments, { ...(editor.config as NonNullable<typeof editor.config>).brand, bankHolder: holder, bankIban: iban });
    if (problem) {
      action.fail(problem);
      return;
    }
    void action.run(async () => {
      await editor.save((current) => ({
        ...current,
        brand: { ...current.brand, bankHolder: holder, bankIban: iban },
        payments,
      }));
      await saveSettings({ ...settings, cardEnabled: card });
      return "Pagos guardados.";
    });
  }

  return (
    <section className="note-card stack">
      <h2>Pagos</h2>
      <label className="check">
        <input type="checkbox" checked={transfer} onChange={(event) => setTransfer(event.target.checked)} />
        Transferencia bancaria
      </label>
      {transfer ? (
        <div className="two">
          <Field label="Titular de la cuenta">
            <input value={holder} onChange={(event) => setHolder(event.target.value)} />
          </Field>
          <Field label="IBAN">
            <input value={iban} onChange={(event) => setIban(event.target.value)} />
          </Field>
        </div>
      ) : null}
      <label className="check">
        <input type="checkbox" checked={cod} onChange={(event) => setCod(event.target.checked)} />
        Contra entrega
      </label>
      <label className="check">
        <input type="checkbox" checked={card} onChange={(event) => setCard(event.target.checked)} />
        Tarjeta (Stripe). Solo aparece en la tienda si el Worker tiene las claves de Stripe.
      </label>
      <p className="muted">Con transferencia o contra entrega el pedido queda en «nuevo» hasta que marcas el pago. El pago con tarjeta lo marca solo el webhook del Worker.</p>
      {editor.needsToken ? <TokenField token={editor.token} onChange={editor.setToken} /> : null}
      <ActionStatus error={action.error} message={action.message} />
      <div className="hero-actions">
        <button className="btn solid" type="button" disabled={action.pending} onClick={save}>
          {action.pending ? "Guardando…" : "Guardar pagos"}
        </button>
      </div>
    </section>
  );
}
