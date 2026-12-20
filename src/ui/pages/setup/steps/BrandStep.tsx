import { Field } from "@/ui/components/Field";
import type { BrandSettings } from "@/domain/setup/setup-config";

type Props = {
  value: BrandSettings;
  onChange: (next: BrandSettings) => void;
};

export function BrandStep({ value, onChange }: Props) {
  function set<K extends keyof BrandSettings>(key: K, next: BrandSettings[K]) {
    onChange({ ...value, [key]: next });
  }

  return (
    <>
      <div>
        <p className="eyebrow">Paso 1 · Marca</p>
        <h1>¿Cómo se llama la tienda?</h1>
        <p className="muted">
          Estos datos salen en la web, en el correo de soporte y en la transferencia del pago.
        </p>
      </div>
      <div className="setup-grid">
        <Field label="Nombre de la tienda">
          <input value={value.name} onChange={(event) => set("name", event.target.value)} />
        </Field>
        <Field label="Correo de soporte">
          <input
            type="email"
            value={value.supportEmail}
            onChange={(event) => set("supportEmail", event.target.value)}
          />
        </Field>
        <Field label="Titular de la cuenta">
          <input value={value.bankHolder} onChange={(event) => set("bankHolder", event.target.value)} />
        </Field>
        <Field label="IBAN para transferencias">
          <input value={value.bankIban} onChange={(event) => set("bankIban", event.target.value)} />
        </Field>
      </div>
    </>
  );
}
