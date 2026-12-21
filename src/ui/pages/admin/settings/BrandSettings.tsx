import { useState, type FormEvent } from "react";
import { Field } from "@/ui/components/Field";
import { brandProblem } from "@/domain/setup/setup-config";
import { ActionStatus, useAction } from "./use-action";
import { TokenField, useSetupEditor } from "./use-setup-editor";

/** Marca y datos fiscales. Los fiscales salen en las páginas legales y en las facturas. */
export function BrandSettings() {
  const editor = useSetupEditor();
  const action = useAction();
  const [draft, setDraft] = useState(() => ({ ...(editor.config?.brand ?? { name: "", supportEmail: "", bankHolder: "", bankIban: "", legalName: "", taxId: "", address: "" }) }));

  if (!editor.config) return <p className="muted">La tienda todavía no está instalada.</p>;

  function submit(event: FormEvent) {
    event.preventDefault();
    const problem = brandProblem(draft);
    if (problem) {
      action.fail(problem);
      return;
    }
    void action.run(async () => {
      await editor.save((current) => ({ ...current, brand: { ...current.brand, ...draft } }));
      return "Marca guardada.";
    });
  }

  return (
    <form className="note-card stack" onSubmit={submit}>
      <h2>Marca</h2>
      <div className="two">
        <Field label="Nombre de la tienda">
          <input value={draft.name} onChange={(event) => setDraft({ ...draft, name: event.target.value })} />
        </Field>
        <Field label="Correo de soporte">
          <input type="email" value={draft.supportEmail} onChange={(event) => setDraft({ ...draft, supportEmail: event.target.value })} />
        </Field>
      </div>
      <h3>Datos fiscales</h3>
      <p className="muted">Opcionales. Salen en las páginas legales y en los documentos del pedido.</p>
      <div className="two">
        <Field label="Razón social">
          <input value={draft.legalName} onChange={(event) => setDraft({ ...draft, legalName: event.target.value })} />
        </Field>
        <Field label="NIF / CIF">
          <input value={draft.taxId} onChange={(event) => setDraft({ ...draft, taxId: event.target.value })} />
        </Field>
      </div>
      <Field label="Dirección fiscal">
        <input value={draft.address} onChange={(event) => setDraft({ ...draft, address: event.target.value })} />
      </Field>
      {editor.needsToken ? <TokenField token={editor.token} onChange={editor.setToken} /> : null}
      <ActionStatus error={action.error} message={action.message} />
      <div className="hero-actions">
        <button className="btn solid" type="submit" disabled={action.pending}>
          {action.pending ? "Guardando…" : "Guardar marca"}
        </button>
      </div>
    </form>
  );
}
