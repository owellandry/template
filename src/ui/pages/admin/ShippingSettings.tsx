import { useState } from "react";
import { Field } from "@/ui/components/Field";
import { MoneyInput } from "@/ui/components/MoneyInput";
import { useShop } from "@/application/shop/shop-context";
import {
  domesticZoneIds,
  domesticZoneLabels,
  shippingConfigProblem,
  type CountryRate,
  type ShippingConfig,
  type ZoneRate,
} from "@/domain/shipping/shipping";

function RateFields({
  rate,
  onChange,
}: {
  rate: ZoneRate;
  onChange: (next: ZoneRate) => void;
}) {
  return (
    <>
      <label className="check">
        <input type="checkbox" checked={rate.enabled} onChange={(event) => onChange({ ...rate, enabled: event.target.checked })} />
        Enviar aquí
      </label>
      <Field label="Precio (€)">
        <MoneyInput cents={rate.priceCents} onChange={(cents) => onChange({ ...rate, priceCents: cents })} />
      </Field>
      <label className="check">
        <input
          type="checkbox"
          checked={rate.freeFromCents !== null}
          onChange={(event) => onChange({ ...rate, freeFromCents: event.target.checked ? 5000 : null })}
        />
        Envío gratis a partir de…
      </label>
      {rate.freeFromCents !== null ? (
        <Field label="Gratis desde (€)">
          <MoneyInput cents={rate.freeFromCents} onChange={(cents) => onChange({ ...rate, freeFromCents: cents })} />
        </Field>
      ) : null}
    </>
  );
}

/** Tarifas de envío por zona, recogida en tienda y pago con tarjeta. Va dentro de Ajustes. */
export function ShippingSettings() {
  const { settings, saveSettings } = useShop();
  const [config, setConfig] = useState<ShippingConfig>(() => structuredClone(settings.shipping));
  const [cardEnabled, setCardEnabled] = useState(settings.cardEnabled);
  // Claves estables para las filas de países: el nombre cambia mientras se escribe.
  const [countryKeys, setCountryKeys] = useState<string[]>(() => settings.shipping.countries.map(() => crypto.randomUUID()));
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  function setZone(id: (typeof domesticZoneIds)[number], rate: ZoneRate) {
    setConfig((current) => ({ ...current, zones: { ...current.zones, [id]: rate } }));
  }

  function setCountry(index: number, next: CountryRate) {
    setConfig((current) => ({
      ...current,
      countries: current.countries.map((entry, position) => (position === index ? next : entry)),
    }));
  }

  async function save() {
    setPending(true);
    setError("");
    setMessage("");
    try {
      const problem = shippingConfigProblem(config);
      if (problem) throw new Error(problem);
      await saveSettings({ shipping: config, cardEnabled });
      setMessage("Envíos y pago guardados.");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "No pude guardar los ajustes.");
    } finally {
      setPending(false);
    }
  }

  return (
    <section className="note-card stack">
      <h2>Envíos y pago con tarjeta</h2>
      <p className="muted">
        La zona sale del código postal (Baleares 07, Canarias 35 y 38, Ceuta y Melilla 51 y 52) y del país. El servidor
        recalcula el envío al crear el pedido.
      </p>
      {domesticZoneIds.map((id) => (
        <fieldset key={id} className="stack">
          <legend>{domesticZoneLabels[id]}</legend>
          <RateFields rate={config.zones[id]} onChange={(rate) => setZone(id, rate)} />
        </fieldset>
      ))}
      <h3>Otros países</h3>
      {config.countries.map((entry, index) => (
        <fieldset key={countryKeys[index]} className="stack">
          <legend>{entry.country || "Nuevo país"}</legend>
          <Field label="País">
            <input value={entry.country} onChange={(event) => setCountry(index, { ...entry, country: event.target.value })} />
          </Field>
          <RateFields rate={entry} onChange={(rate) => setCountry(index, { ...entry, ...rate })} />
          <button
            className="btn tiny danger"
            type="button"
            onClick={() => {
              setConfig((current) => ({ ...current, countries: current.countries.filter((_, i) => i !== index) }));
              setCountryKeys((keys) => keys.filter((_, i) => i !== index));
            }}
          >
            Quitar país
          </button>
        </fieldset>
      ))}
      <button
        className="btn"
        type="button"
        onClick={() => {
          setConfig((current) => ({
            ...current,
            countries: [...current.countries, { country: "", enabled: true, priceCents: 1290, freeFromCents: null }],
          }));
          setCountryKeys((keys) => [...keys, crypto.randomUUID()]);
        }}
      >
        Añadir país
      </button>
      <h3>Recogida en tienda</h3>
      <label className="check">
        <input
          type="checkbox"
          checked={config.pickupEnabled}
          onChange={(event) => setConfig({ ...config, pickupEnabled: event.target.checked })}
        />
        Ofrecer recogida sin gastos de envío
      </label>
      <Field label="Cómo se llama en la tienda">
        <input value={config.pickupLabel} onChange={(event) => setConfig({ ...config, pickupLabel: event.target.value })} />
      </Field>
      <h3>Tarjeta</h3>
      <label className="check">
        <input type="checkbox" checked={cardEnabled} onChange={(event) => setCardEnabled(event.target.checked)} />
        Ofrecer pago con tarjeta (Stripe). Solo aparece en la tienda si el Worker tiene las claves de Stripe.
      </label>
      {error ? <p className="form-error">{error}</p> : null}
      {message ? <p className="coupon-ok">{message}</p> : null}
      <div className="hero-actions">
        <button className="btn solid" type="button" disabled={pending} onClick={() => void save()}>
          {pending ? "Guardando…" : "Guardar envíos y pago"}
        </button>
      </div>
    </section>
  );
}
