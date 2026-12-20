import { shop, type ShippingSettings } from "@/domain/shared/shop";

/**
 * Envío por zona. La misma lógica vive en SQL (`place_order`, función
 * `casa_lote_shipping_quote`): si cambias algo aquí, cámbialo también allí.
 */
export type DomesticZoneId = "peninsula" | "baleares" | "canarias" | "ceuta_melilla";

export const domesticZoneLabels: Record<DomesticZoneId, string> = {
  peninsula: "Península",
  baleares: "Baleares",
  canarias: "Canarias",
  ceuta_melilla: "Ceuta y Melilla",
};

export const domesticZoneIds = Object.keys(domesticZoneLabels) as DomesticZoneId[];

export type ZoneRate = {
  enabled: boolean;
  priceCents: number;
  /** Subtotal desde el que el envío es gratis. `null` = nunca es gratis. */
  freeFromCents: number | null;
};

export type CountryRate = ZoneRate & { country: string };

export type ShippingConfig = {
  zones: Record<DomesticZoneId, ZoneRate>;
  countries: CountryRate[];
  pickupEnabled: boolean;
  pickupLabel: string;
};

export type Destination = { country: string; postalCode: string };

export type ResolvedRate = {
  /** `pais` para internacional, `recogida` si el cliente recoge. */
  zone: DomesticZoneId | "pais" | "recogida";
  label: string;
  priceCents: number;
  freeFromCents: number | null;
};

type BaseRates = Pick<ShippingSettings, "shippingCents" | "freeShippingFromCents">;

/** Tarifas por defecto, derivadas de la tarifa base de la península. */
export function defaultShippingConfig(base: BaseRates = shop): ShippingConfig {
  const double = base.freeShippingFromCents > 0 ? base.freeShippingFromCents * 2 : null;
  return {
    zones: {
      peninsula: { enabled: true, priceCents: base.shippingCents, freeFromCents: base.freeShippingFromCents },
      baleares: { enabled: true, priceCents: base.shippingCents + 500, freeFromCents: double },
      canarias: { enabled: true, priceCents: base.shippingCents + 1000, freeFromCents: null },
      ceuta_melilla: { enabled: true, priceCents: base.shippingCents + 1000, freeFromCents: null },
    },
    countries: [
      { country: "Portugal", enabled: true, priceCents: base.shippingCents + 300, freeFromCents: double },
    ],
    pickupEnabled: false,
    pickupLabel: "Recogida en tienda",
  };
}

/** Minúsculas y sin tildes, para comparar países y buscar. */
export function foldText(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

const SPAIN = new Set(["espana", "spain", "es", "reino de espana"]);

export function isSpain(country: string): boolean {
  return SPAIN.has(foldText(country));
}

export function zoneForPostalCode(postalCode: string): DomesticZoneId {
  const prefix = postalCode.trim().slice(0, 2);
  if (prefix === "07") return "baleares";
  if (prefix === "35" || prefix === "38") return "canarias";
  if (prefix === "51" || prefix === "52") return "ceuta_melilla";
  return "peninsula";
}

/** La tarifa que toca a un destino, o `null` si la tienda no envía allí. */
export function resolveRate(config: ShippingConfig, destination: Destination): ResolvedRate | null {
  if (isSpain(destination.country || "España")) {
    const zone = zoneForPostalCode(destination.postalCode);
    const rate = config.zones[zone];
    if (!rate.enabled) return null;
    return { zone, label: domesticZoneLabels[zone], priceCents: rate.priceCents, freeFromCents: rate.freeFromCents };
  }
  const wanted = foldText(destination.country);
  const rate = config.countries.find((entry) => entry.enabled && foldText(entry.country) === wanted);
  if (!rate) return null;
  return { zone: "pais", label: rate.country, priceCents: rate.priceCents, freeFromCents: rate.freeFromCents };
}

export function pickupRate(config: ShippingConfig): ResolvedRate | null {
  if (!config.pickupEnabled) return null;
  return { zone: "recogida", label: config.pickupLabel, priceCents: 0, freeFromCents: 0 };
}

/** Coste de envío de un subtotal (ya con el descuento aplicado) para una tarifa. */
export function shippingForRate(rate: ResolvedRate, subtotalCents: number): number {
  if (subtotalCents <= 0) return 0;
  if (rate.freeFromCents !== null && subtotalCents >= rate.freeFromCents) return 0;
  return rate.priceCents;
}

export const NO_SERVICE_MESSAGE = "Todavía no enviamos a ese destino.";

function cents(value: unknown, fallback: number, max = 100_000): number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0 && value <= max
    ? value
    : fallback;
}

function rate(value: unknown, fallback: ZoneRate): ZoneRate {
  const raw = (typeof value === "object" && value !== null ? value : {}) as Record<string, unknown>;
  return {
    enabled: typeof raw.enabled === "boolean" ? raw.enabled : fallback.enabled,
    priceCents: cents(raw.priceCents, fallback.priceCents),
    freeFromCents:
      raw.freeFromCents === null
        ? null
        : cents(raw.freeFromCents, fallback.freeFromCents ?? 0, 10_000_000),
  };
}

/** Lee una configuración guardada (JSON de la BD o del almacén demo) y la completa con valores por defecto. */
export function parseShippingConfig(raw: unknown, base: BaseRates = shop): ShippingConfig {
  const defaults = defaultShippingConfig(base);
  if (typeof raw !== "object" || raw === null) return defaults;
  const source = raw as Record<string, unknown>;
  const zonesRaw = (typeof source.zones === "object" && source.zones !== null ? source.zones : {}) as Record<string, unknown>;
  const zones = Object.fromEntries(
    domesticZoneIds.map((id) => [id, rate(zonesRaw[id], defaults.zones[id])]),
  ) as Record<DomesticZoneId, ZoneRate>;
  const countries = Array.isArray(source.countries)
    ? source.countries.flatMap((entry): CountryRate[] => {
        if (typeof entry !== "object" || entry === null) return [];
        const item = entry as Record<string, unknown>;
        const country = typeof item.country === "string" ? item.country.trim().slice(0, 40) : "";
        if (country.length < 2) return [];
        return [{ country, ...rate(item, { enabled: true, priceCents: 0, freeFromCents: null }) }];
      })
    : defaults.countries;
  return {
    zones,
    countries,
    pickupEnabled: typeof source.pickupEnabled === "boolean" ? source.pickupEnabled : false,
    pickupLabel:
      typeof source.pickupLabel === "string" && source.pickupLabel.trim()
        ? source.pickupLabel.trim().slice(0, 60)
        : defaults.pickupLabel,
  };
}

/** Valida lo que escribe el admin. Devuelve un mensaje o `null`. */
export function shippingConfigProblem(config: ShippingConfig): string | null {
  const check = (label: string, value: ZoneRate): string | null => {
    if (!Number.isSafeInteger(value.priceCents) || value.priceCents < 0 || value.priceCents > 100_000) {
      return `El precio de envío de ${label} no es válido.`;
    }
    if (
      value.freeFromCents !== null &&
      (!Number.isSafeInteger(value.freeFromCents) || value.freeFromCents < 0 || value.freeFromCents > 10_000_000)
    ) {
      return `El envío gratis de ${label} no es válido.`;
    }
    return null;
  };
  for (const id of domesticZoneIds) {
    const problem = check(domesticZoneLabels[id], config.zones[id]);
    if (problem) return problem;
  }
  const seen = new Set<string>();
  for (const entry of config.countries) {
    const name = entry.country.trim();
    if (name.length < 2 || name.length > 40) return "Escribe el nombre de cada país.";
    const key = foldText(name);
    if (seen.has(key) || SPAIN.has(key)) return `El país «${name}» está repetido o es España.`;
    seen.add(key);
    const problem = check(name, entry);
    if (problem) return problem;
  }
  if (config.pickupLabel.trim().length < 2 || config.pickupLabel.length > 60) {
    return "Escribe cómo se llama la recogida.";
  }
  return null;
}
