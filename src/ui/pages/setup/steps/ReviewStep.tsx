import type { SetupConfig } from "@/domain/setup/setup-config";

function maskKey(key: string): string {
  const trimmed = key.trim();
  if (trimmed.length <= 12) return "••••";
  return `${trimmed.slice(0, 8)}…${trimmed.slice(-4)}`;
}

export function ReviewStep({ config }: { config: SetupConfig }) {
  return (
    <>
      <div>
        <p className="eyebrow">Paso 3 · Resumen</p>
        <h1>Todo listo para instalar.</h1>
        <p className="muted">
          Revisa que sea correcto. Al instalar, <code>/setup</code> queda deshabilitado en este
          navegador.
        </p>
      </div>
      <dl className="setup-summary">
        <div className="setup-summary-row">
          <span>Tienda</span>
          <span>{config.brand.name}</span>
        </div>
        <div className="setup-summary-row">
          <span>Soporte</span>
          <span>{config.brand.supportEmail}</span>
        </div>
        <div className="setup-summary-row">
          <span>Cobro</span>
          <span>
            {config.brand.bankHolder} · {config.brand.bankIban}
          </span>
        </div>
        <div className="setup-summary-row">
          <span>Datos</span>
          <span>{config.data.mode === "demo" ? "Demo (este navegador)" : config.data.url}</span>
        </div>
        {config.data.mode === "supabase" ? (
          <div className="setup-summary-row">
            <span>Clave anon</span>
            <span>{maskKey(config.data.anonKey)}</span>
          </div>
        ) : null}
      </dl>
    </>
  );
}
