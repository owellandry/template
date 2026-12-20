import { formatIban } from "@/domain/payment/iban";
import { formatMoney } from "@/domain/shared/money";
import type { SetupConfig } from "@/domain/setup/setup-config";

function maskKey(key: string): string {
  const trimmed = key.trim();
  if (trimmed.length <= 12) return "••••";
  return `${trimmed.slice(0, 8)}…${trimmed.slice(-4)}`;
}

type Props = {
  config: SetupConfig;
  source: "server" | "local";
  adminEmail: string | null;
};

export function ReviewStep({ config, source, adminEmail }: Props) {
  const { shop, payments } = config;
  const methods = [
    payments.transferEnabled ? "Transferencia" : null,
    payments.cashOnDeliveryEnabled ? "Contra entrega" : null,
  ].filter((method): method is string => method !== null);

  return (
    <>
      <div>
        <p className="eyebrow">Resumen</p>
        <h1>Todo listo para instalar.</h1>
        <p className="muted">
          Revisa que sea correcto. Al instalar, <code>/setup</code> queda deshabilitado
          {source === "server" ? " en todo el despliegue." : " en este navegador."}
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
          <span>Moneda</span>
          <span>{shop.currency}</span>
        </div>
        <div className="setup-summary-row">
          <span>Envío</span>
          <span>
            {formatMoney(shop.shippingCents, shop.currency)}
            {shop.freeShippingFromCents > 0
              ? `, gratis desde ${formatMoney(shop.freeShippingFromCents, shop.currency)}`
              : ", siempre gratis"}
          </span>
        </div>
        <div className="setup-summary-row">
          <span>Pagos</span>
          <span>{methods.join(" y ")}</span>
        </div>
        {payments.transferEnabled ? (
          <div className="setup-summary-row">
            <span>Cobro</span>
            <span>
              {config.brand.bankHolder} · {formatIban(config.brand.bankIban)}
            </span>
          </div>
        ) : null}
        <div className="setup-summary-row">
          <span>Datos</span>
          <span>
            {config.data.mode === "demo"
              ? `Demo (este navegador, ${config.data.seed === "vacia" ? "tienda vacía" : "con piezas de ejemplo"})`
              : config.data.url}
          </span>
        </div>
        {config.data.mode === "supabase" ? (
          <>
            <div className="setup-summary-row">
              <span>Clave anon</span>
              <span>{maskKey(config.data.anonKey)}</span>
            </div>
            <div className="setup-summary-row">
              <span>Administrador</span>
              <span>{adminEmail ?? "A mano (SQL del README)"}</span>
            </div>
          </>
        ) : null}
      </dl>
    </>
  );
}
