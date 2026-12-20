import { Field } from "@/ui/components/Field";

export type AdminDraft = {
  skip: boolean;
  email: string;
  password: string;
  repeat: string;
};

export function adminProblem(value: AdminDraft): string | null {
  if (value.skip) return null;
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.email.trim())) return "El correo del administrador no es válido.";
  if (value.password.length < 8) return "La clave tiene que tener al menos 8 caracteres.";
  if (value.password !== value.repeat) return "Las dos claves no coinciden.";
  return null;
}

type Props = {
  value: AdminDraft;
  onChange: (next: AdminDraft) => void;
};

export function AdminStep({ value, onChange }: Props) {
  return (
    <>
      <div>
        <p className="eyebrow">Administrador</p>
        <h1>¿Quién gestiona la tienda?</h1>
        <p className="muted">
          Creamos tu cuenta en Supabase y la hacemos administradora. Solo funciona mientras el
          proyecto no tenga ningún administrador.
        </p>
      </div>
      <label className={`setup-toggle ${value.skip ? "on" : ""}`}>
        <input
          type="checkbox"
          checked={value.skip}
          onChange={(event) => onChange({ ...value, skip: event.target.checked })}
        />
        <span>
          <strong>Prefiero crear el administrador a mano</strong>
          <small>
            Usa el SQL del README. Tendrás que guardar también los ajustes de envío y pago
            (<code>shop_settings</code>) con ese SQL.
          </small>
        </span>
      </label>
      {value.skip ? null : (
        <div className="setup-grid">
          <Field label="Correo del administrador">
            <input
              type="email"
              autoComplete="off"
              value={value.email}
              onChange={(event) => onChange({ ...value, email: event.target.value })}
            />
          </Field>
          <Field label="Clave (mínimo 8 caracteres)">
            <input
              type="password"
              autoComplete="new-password"
              value={value.password}
              onChange={(event) => onChange({ ...value, password: event.target.value })}
            />
          </Field>
          <Field label="Repite la clave">
            <input
              type="password"
              autoComplete="new-password"
              value={value.repeat}
              onChange={(event) => onChange({ ...value, repeat: event.target.value })}
            />
          </Field>
          <p className="setup-note">
            La clave solo viaja a tu proyecto de Supabase. No se guarda en este navegador ni en el
            servidor de la tienda.
          </p>
        </div>
      )}
    </>
  );
}
