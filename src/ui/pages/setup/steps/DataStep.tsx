import { Field } from "@/ui/components/Field";
import type { DataSettings } from "@/domain/setup/setup-config";

type Props = {
  value: DataSettings;
  onChange: (next: DataSettings) => void;
};

export function DataStep({ value, onChange }: Props) {
  return (
    <>
      <div>
        <p className="eyebrow">Paso 2 · Datos</p>
        <h1>Dónde vive la tienda.</h1>
        <p className="muted">
          Puedes probar sin nada (demo en este navegador) o conectar tu proyecto de Supabase.
        </p>
      </div>
      <div className="setup-modes">
        <button
          type="button"
          className={`setup-mode ${value.mode === "demo" ? "on" : ""}`}
          onClick={() => onChange({ ...value, mode: "demo" })}
        >
          <strong>Demo</strong>
          <span>Cero configuración. Los datos se guardan en este navegador.</span>
        </button>
        <button
          type="button"
          className={`setup-mode ${value.mode === "supabase" ? "on" : ""}`}
          onClick={() => onChange({ ...value, mode: "supabase" })}
        >
          <strong>Supabase</strong>
          <span>Productos y pedidos reales en tu proyecto.</span>
        </button>
      </div>

      {value.mode === "supabase" ? (
        <div className="setup-grid">
          <Field label="URL del proyecto">
            <input
              placeholder="https://xxxx.supabase.co"
              value={value.url}
              onChange={(event) => onChange({ ...value, url: event.target.value })}
            />
          </Field>
          <Field label="Clave anon (pública)">
            <input
              value={value.anonKey}
              onChange={(event) => onChange({ ...value, anonKey: event.target.value })}
            />
          </Field>
          <p className="setup-note">
            Antes de instalar, ejecuta <code>supabase/schema.sql</code> en el SQL Editor. La clave{" "}
            <code>service_role</code> nunca va en la web.
          </p>
          <p className="setup-note">
            Para entrar al panel, crea tu usuario en Supabase → Authentication y hazlo admin con el
            SQL del README.
          </p>
        </div>
      ) : (
        <p className="setup-note">
          En demo entras al panel con cualquier correo y la clave «lote». Los cambios se quedan en
          este navegador.
        </p>
      )}
    </>
  );
}
