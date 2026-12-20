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
        <p className="eyebrow">Marca</p>
        <h1>¿Cómo se llama la tienda?</h1>
        <p className="muted">Estos datos salen en la web y en el correo de soporte.</p>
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
      </div>
    </>
  );
}
