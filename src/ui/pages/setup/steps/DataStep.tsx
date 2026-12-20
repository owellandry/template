import { useState } from "react";
import { Field } from "@/ui/components/Field";
import type { ConnectionReport } from "@/application/ports/connection-tester";
import type { DataSettings } from "@/domain/setup/setup-config";
import { testSupabaseConnection } from "@/infrastructure/supabase/connection-test";

type Props = {
  value: DataSettings;
  onChange: (next: DataSettings) => void;
};

export function DataStep({ value, onChange }: Props) {
  const [testing, setTesting] = useState(false);
  const [report, setReport] = useState<ConnectionReport | null>(null);

  function change(next: DataSettings) {
    setReport(null);
    onChange(next);
  }

  async function runTest() {
    setTesting(true);
    setReport(null);
    setReport(await testSupabaseConnection(value.url, value.anonKey));
    setTesting(false);
  }

  return (
    <>
      <div>
        <p className="eyebrow">Datos</p>
        <h1>Dónde vive la tienda.</h1>
        <p className="muted">
          Puedes probar sin nada (demo en este navegador) o conectar tu proyecto de Supabase.
        </p>
      </div>
      <div className="setup-modes">
        <button
          type="button"
          className={`setup-mode ${value.mode === "demo" ? "on" : ""}`}
          onClick={() => change({ ...value, mode: "demo" })}
        >
          <strong>Demo</strong>
          <span>Cero configuración. Los datos se guardan en este navegador.</span>
        </button>
        <button
          type="button"
          className={`setup-mode ${value.mode === "supabase" ? "on" : ""}`}
          onClick={() => change({ ...value, mode: "supabase" })}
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
              onChange={(event) => change({ ...value, url: event.target.value })}
            />
          </Field>
          <Field label="Clave anon (pública)">
            <input
              value={value.anonKey}
              onChange={(event) => change({ ...value, anonKey: event.target.value })}
            />
          </Field>
          <div className="setup-result">
            <div>
              <button
                className="btn"
                type="button"
                disabled={testing || !value.url.trim() || !value.anonKey.trim()}
                onClick={() => void runTest()}
              >
                {testing ? "Probando…" : "Probar conexión"}
              </button>
            </div>
            {report ? (
              <>
                <p className={report.ok ? "setup-note" : "form-error"} role={report.ok ? "status" : "alert"}>{report.message}</p>
                {report.checks.length > 0 ? (
                  <ul className="setup-checks">
                    {report.checks.map((check) => (
                      <li key={check.id}>
                        <span>{check.label}</span>
                        <span className={check.ok ? "ok" : "bad"}>{check.ok ? "✓" : "✗"} {check.detail}</span>
                      </li>
                    ))}
                  </ul>
                ) : null}
              </>
            ) : null}
          </div>
          <p className="setup-note">
            Antes de instalar, ejecuta <code>supabase/schema.sql</code> en el SQL Editor. La clave{" "}
            <code>service_role</code> nunca va en la web.
          </p>
        </div>
      ) : (
        <div className="setup-grid">
          <p className="setup-note">
            En demo entras al panel con cualquier correo y la clave «lote». Los cambios se quedan en
            este navegador.
          </p>
          <div className="setup-modes">
            <button
              type="button"
              className={`setup-mode ${value.seed === "ejemplo" ? "on" : ""}`}
              onClick={() => change({ ...value, seed: "ejemplo" })}
            >
              <strong>Con piezas de ejemplo</strong>
              <span>Talleres, piezas y pedidos de muestra para recorrer la tienda.</span>
            </button>
            <button
              type="button"
              className={`setup-mode ${value.seed === "vacia" ? "on" : ""}`}
              onClick={() => change({ ...value, seed: "vacia" })}
            >
              <strong>Tienda vacía</strong>
              <span>Empiezas desde cero y cargas tus propias piezas.</span>
            </button>
          </div>
        </div>
      )}
    </>
  );
}
