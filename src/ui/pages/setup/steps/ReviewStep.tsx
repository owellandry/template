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
          <dt>Tienda</dt>
          <dd>{config.brand.name}</dd>
        </div>
        <div className="setup-summary-row">
          <dt>Soporte</dt>
          <dd>{config.brand.supportEmail}</dd>
        </div>
        <div className="setup-summary-row">
          <dt>Moneda</dt>
          <dd>{shop.currency}</dd>
        </div>
        <div className="setup-summary-row">
          <dt>Envío</dt>
          <dd>
            {formatMoney(shop.shippingCents, shop.currency)}
            {shop.freeShippingFromCents > 0
              ? `, gratis desde ${formatMoney(shop.freeShippingFromCents, shop.currency)}`
              : ", siempre gratis"}
          </dd>
        </div>
        <div className="setup-summary-row">
          <dt>Pagos</dt>
          <dd>{methods.join(" y ")}</dd>
        </div>
        {payments.transferEnabled ? (
          <div className="setup-summary-row">
            <dt>Cobro</dt>
            <dd>
              {config.brand.bankHolder} · {formatIban(config.brand.bankIban)}
            </dd>
          </div>
        ) : null}
        <div className="setup-summary-row">
          <dt>Datos</dt>
          <dd>
            {config.data.mode === "demo"
              ? `Demo (este navegador, ${config.data.seed === "vacia" ? "tienda vacía" : "con piezas de ejemplo"})`
              : config.data.url}
          </dd>
        </div>
        {config.data.mode === "supabase" ? (
          <>
            <div className="setup-summary-row">
              <dt>Clave anon</dt>
              <dd>{maskKey(config.data.anonKey)}</dd>
            </div>
            <div className="setup-summary-row">
              <dt>Administrador</dt>
              <dd>{adminEmail ?? "A mano (SQL del README)"}</dd>
            </div>
          </>
        ) : null}
      </dl>
    </>
  );
}
