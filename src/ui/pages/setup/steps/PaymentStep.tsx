import { Field } from "@/ui/components/Field";
import { MoneyInput } from "@/ui/components/MoneyInput";
import { ibanProblem } from "@/domain/payment/iban";
import { CURRENCIES } from "@/domain/shared/shop";
import type { BrandSettings, SetupConfig } from "@/domain/setup/setup-config";

type Props = {
  value: Pick<SetupConfig, "shop" | "payments" | "brand">;
  onChange: (next: Pick<SetupConfig, "shop" | "payments" | "brand">) => void;
};

const CURRENCY_NAMES: Record<(typeof CURRENCIES)[number], string> = {
  EUR: "Euro (€)",
  USD: "Dólar estadounidense ($)",
  GBP: "Libra esterlina (£)",
  MXN: "Peso mexicano (MXN)",
};

export function PaymentStep({ value, onChange }: Props) {
  const { shop, payments, brand } = value;
  const ibanIssue = payments.transferEnabled && brand.bankIban.trim() ? ibanProblem(brand.bankIban) : null;

  function setBrand<K extends keyof BrandSettings>(key: K, next: BrandSettings[K]) {
    onChange({ ...value, brand: { ...brand, [key]: next } });
  }

  return (
    <>
      <div>
        <p className="eyebrow">Envío y cobro</p>
        <h1>Cuánto cuesta y cómo se paga.</h1>
        <p className="muted">
          Estos números son la única fuente: la tienda y, con Supabase, la función que crea los
          pedidos los leen de aquí.
        </p>
      </div>

      <div className="setup-grid">
        <Field label="Moneda">
          <select
            value={shop.currency}
            onChange={(event) =>
              onChange({
                ...value,
                shop: { ...shop, currency: CURRENCIES.find((code) => code === event.target.value) ?? shop.currency },
              })
            }
          >
            {CURRENCIES.map((code) => (
              <option key={code} value={code}>
                {CURRENCY_NAMES[code]}
              </option>
            ))}
          </select>
        </Field>
        <div className="two">
          <Field label="Precio del envío">
            <MoneyInput
              cents={shop.shippingCents}
              onChange={(cents) => onChange({ ...value, shop: { ...shop, shippingCents: cents } })}
            />
          </Field>
          <Field label="Envío gratis desde">
            <MoneyInput
              cents={shop.freeShippingFromCents}
              onChange={(cents) => onChange({ ...value, shop: { ...shop, freeShippingFromCents: cents } })}
            />
          </Field>
        </div>
        <p className="setup-note">Pon 0 en «Envío gratis desde» para no cobrar envío nunca.</p>
      </div>

      <div className="setup-grid">
        <label className={`setup-toggle ${payments.transferEnabled ? "on" : ""}`}>
          <input
            type="checkbox"
            checked={payments.transferEnabled}
            onChange={(event) =>
              onChange({ ...value, payments: { ...payments, transferEnabled: event.target.checked } })
            }
          />
          <span>
            <strong>Transferencia</strong>
            <small>El cliente recibe tu IBAN y el taller no envía hasta que entra el pago.</small>
          </span>
        </label>
        <label className={`setup-toggle ${payments.cashOnDeliveryEnabled ? "on" : ""}`}>
          <input
            type="checkbox"
            checked={payments.cashOnDeliveryEnabled}
            onChange={(event) =>
              onChange({ ...value, payments: { ...payments, cashOnDeliveryEnabled: event.target.checked } })
            }
          />
          <span>
            <strong>Contra entrega</strong>
            <small>Se paga al recibir. Confirma antes que el taller lo acepta.</small>
          </span>
        </label>
        <label className="setup-toggle">
          <input type="checkbox" checked={false} disabled aria-describedby="card-info" readOnly />
          <span>
            <strong>Tarjeta (Stripe)</strong>
            <small id="card-info">
              No se activa aquí. Requiere las claves de Stripe como secretos del Worker (STRIPE_SECRET_KEY y
              STRIPE_WEBHOOK_SECRET); sin ellas la opción no aparece en la tienda. Pasos en docs/contracts/payments.md.
            </small>
          </span>
        </label>
      </div>

      {payments.transferEnabled ? (
        <div className="setup-grid">
          <Field label="Titular de la cuenta">
            <input value={brand.bankHolder} onChange={(event) => setBrand("bankHolder", event.target.value)} />
          </Field>
          <Field label="IBAN para transferencias">
            <input
              value={brand.bankIban}
              aria-invalid={ibanIssue !== null}
              autoComplete="off"
              onChange={(event) => setBrand("bankIban", event.target.value)}
            />
          </Field>
          {ibanIssue ? (
            <p className="form-error" role="alert">{ibanIssue}</p>
          ) : (
            <p className="setup-note">
              Se comprueban los dígitos de control. Para probar, sirve el IBAN de ejemplo
              ES91 2100 0418 4502 0005 1332.
            </p>
          )}
        </div>
      ) : null}
    </>
  );
}
