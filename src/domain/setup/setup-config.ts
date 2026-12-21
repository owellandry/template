import { defaultBrand, type Brand } from "@/domain/shared/brand";
import { ibanProblem } from "@/domain/payment/iban";
import {
  defaultPaymentSettings,
  defaultShippingSettings,
  isCurrency,
  type PaymentSettings,
  type ShippingSettings,
} from "@/domain/shared/shop";

/** Versión actual del formato. Súbela y añade una entrada en `MIGRATIONS` al cambiarlo. */
export const SETUP_VERSION = 2;

export type DataMode = "demo" | "supabase";
export type SeedMode = "ejemplo" | "vacia";

export type BrandSettings = Brand;
export type ShopSettings = ShippingSettings;

export type DataSettings = {
  mode: DataMode;
  url: string;
  anonKey: string;
  /** Solo en modo demo: arrancar con piezas de ejemplo o con la tienda vacía. */
  seed: SeedMode;
};

export type SetupConfig = {
  version: number;
  completedAt: string | null;
  brand: BrandSettings;
  shop: ShopSettings;
  payments: PaymentSettings;
  data: DataSettings;
};

export function defaultSetupConfig(): SetupConfig {
  return {
    version: SETUP_VERSION,
    completedAt: null,
    brand: { ...defaultBrand },
    shop: { ...defaultShippingSettings },
    payments: { ...defaultPaymentSettings },
    data: { mode: "demo", url: "", anonKey: "", seed: "ejemplo" },
  };
}

export function isSetupComplete(config: SetupConfig | null): boolean {
  return !!config && config.version === SETUP_VERSION && !!config.completedAt;
}

// ---------------------------------------------------------------------------
// Migraciones
// ---------------------------------------------------------------------------

type Raw = Record<string, unknown>;

function isRecord(value: unknown): value is Raw {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** Cada entrada lleva una configuración de la versión N a la N+1. */
const MIGRATIONS: Record<number, (raw: Raw) => Raw> = {
  // v1 → v2: envío, moneda, métodos de pago y semilla.
  1: (raw) => ({
    ...raw,
    shop: isRecord(raw.shop) ? raw.shop : { ...defaultShippingSettings },
    payments: isRecord(raw.payments) ? raw.payments : { ...defaultPaymentSettings },
    data: { seed: "ejemplo", ...(isRecord(raw.data) ? raw.data : {}) },
  }),
};

function text(value: unknown, fallback: string): string {
  return typeof value === "string" ? value : fallback;
}

function cents(value: unknown, fallback: number): number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0 ? value : fallback;
}

function flag(value: unknown, fallback: boolean): boolean {
  return typeof value === "boolean" ? value : fallback;
}

/**
 * Convierte cualquier cosa guardada (localStorage, KV, borrador, petición) en
 * una configuración válida de la versión actual. Devuelve null si no se puede
 * interpretar o si viene de una versión más nueva que esta aplicación.
 */
export function migrateSetup(input: unknown): SetupConfig | null {
  if (!isRecord(input)) return null;
  let version = input.version;
  if (typeof version !== "number" || !Number.isInteger(version) || version < 1) return null;
  if (version > SETUP_VERSION) return null;

  let raw: Raw = input;
  while (version < SETUP_VERSION) {
    const step = MIGRATIONS[version];
    if (!step) return null;
    raw = step(raw);
    version += 1;
  }

  const base = defaultSetupConfig();
  const brand = isRecord(raw.brand) ? raw.brand : {};
  const shop = isRecord(raw.shop) ? raw.shop : {};
  const payments = isRecord(raw.payments) ? raw.payments : {};
  const data = isRecord(raw.data) ? raw.data : {};

  return {
    version: SETUP_VERSION,
    completedAt: typeof raw.completedAt === "string" ? raw.completedAt : null,
    brand: {
      name: text(brand.name, base.brand.name),
      supportEmail: text(brand.supportEmail, base.brand.supportEmail),
      bankHolder: text(brand.bankHolder, base.brand.bankHolder),
      bankIban: text(brand.bankIban, base.brand.bankIban),
      legalName: text(brand.legalName, base.brand.legalName),
      taxId: text(brand.taxId, base.brand.taxId),
      address: text(brand.address, base.brand.address),
    },
    shop: {
      currency: isCurrency(shop.currency) ? shop.currency : base.shop.currency,
      shippingCents: cents(shop.shippingCents, base.shop.shippingCents),
      freeShippingFromCents: cents(shop.freeShippingFromCents, base.shop.freeShippingFromCents),
    },
    payments: {
      transferEnabled: flag(payments.transferEnabled, base.payments.transferEnabled),
      cashOnDeliveryEnabled: flag(payments.cashOnDeliveryEnabled, base.payments.cashOnDeliveryEnabled),
    },
    data: {
      mode: data.mode === "supabase" ? "supabase" : "demo",
      url: text(data.url, ""),
      anonKey: text(data.anonKey, ""),
      seed: data.seed === "vacia" ? "vacia" : "ejemplo",
    },
  };
}

// ---------------------------------------------------------------------------
// Validación
// ---------------------------------------------------------------------------

const MAX_SHIPPING_CENTS = 100_000;
const MAX_FREE_FROM_CENTS = 10_000_000;

export function brandProblem(value: BrandSettings): string | null {
  if (value.name.trim().length < 2) return "Escribe el nombre de la tienda.";
  if (value.name.trim().length > 60) return "El nombre de la tienda es demasiado largo.";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.supportEmail.trim())) {
    return "El correo de soporte no es válido.";
  }
  if (value.legalName.length > 120) return "La razón social es demasiado larga.";
  if (value.address.length > 200) return "La dirección es demasiado larga.";
  if (value.taxId.trim() && !/^[A-Za-z0-9][A-Za-z0-9 .-]{4,19}$/.test(value.taxId.trim())) {
    return "El NIF/CIF no es válido.";
  }
  return null;
}

export function shopProblem(value: ShopSettings): string | null {
  if (!isCurrency(value.currency)) return "Elige una moneda de la lista.";
  if (!Number.isSafeInteger(value.shippingCents) || value.shippingCents < 0) {
    return "El precio del envío no puede ser negativo.";
  }
  if (value.shippingCents > MAX_SHIPPING_CENTS) return "El precio del envío es demasiado alto.";
  if (!Number.isSafeInteger(value.freeShippingFromCents) || value.freeShippingFromCents < 0) {
    return "El importe del envío gratis no puede ser negativo.";
  }
  if (value.freeShippingFromCents > MAX_FREE_FROM_CENTS) {
    return "El importe del envío gratis es demasiado alto.";
  }
  return null;
}

export function paymentsProblem(value: PaymentSettings, brandValue: BrandSettings): string | null {
  if (!value.transferEnabled && !value.cashOnDeliveryEnabled) {
    return "Activa al menos un método de pago.";
  }
  if (value.transferEnabled) {
    if (brandValue.bankHolder.trim().length < 2) return "Escribe el titular de la cuenta.";
    return ibanProblem(brandValue.bankIban);
  }
  return null;
}

/** Rol que declara una clave JWT de Supabase (`anon`, `service_role`…), o null si no es un JWT. */
export function jwtRole(key: string): string | null {
  const parts = key.trim().split(".");
  if (parts.length !== 3 || !parts[1]) return null;
  try {
    const base64 = parts[1].replace(/-/g, "+").replace(/_/g, "/");
    const padded = base64 + "=".repeat((4 - (base64.length % 4)) % 4);
    const payload: unknown = JSON.parse(atob(padded));
    if (typeof payload === "object" && payload !== null && "role" in payload) {
      const role = (payload as { role: unknown }).role;
      return typeof role === "string" ? role : null;
    }
  } catch {
    return null;
  }
  return null;
}

export function dataProblem(value: DataSettings): string | null {
  if (value.mode === "demo") return null;
  const url = value.url.trim();
  const key = value.anonKey.trim();
  let parsed: URL | null = null;
  try {
    parsed = new URL(url);
  } catch {
    parsed = null;
  }
  if (!parsed || parsed.protocol !== "https:") {
    return "La URL del proyecto tiene que empezar por https://";
  }
  if (key.length < 20) return "Falta la clave anon del proyecto.";
  if (jwtRole(key) === "service_role" || key.startsWith("sb_secret_")) {
    return "Esa es una clave secreta (service_role). No la pongas en la web: usa la clave anon.";
  }
  return null;
}

/** Validación completa, la misma en el asistente y en el Worker. */
export function setupProblem(config: SetupConfig): string | null {
  return (
    brandProblem(config.brand) ??
    shopProblem(config.shop) ??
    paymentsProblem(config.payments, config.brand) ??
    dataProblem(config.data)
  );
}

/** ¿Cambia el backend (modo de datos, URL o clave)? Eso exige confirmación explícita al editar. */
export function backendChanged(before: SetupConfig, after: SetupConfig): boolean {
  return (
    before.data.mode !== after.data.mode ||
    before.data.url !== after.data.url ||
    before.data.anonKey !== after.data.anonKey
  );
}

/** Quita espacios sobrantes antes de guardar. */
export function normalizeSetup(config: SetupConfig): SetupConfig {
  return {
    ...config,
    brand: {
      name: config.brand.name.trim(),
      supportEmail: config.brand.supportEmail.trim(),
      bankHolder: config.brand.bankHolder.trim(),
      bankIban: config.brand.bankIban.trim(),
      legalName: config.brand.legalName.trim(),
      taxId: config.brand.taxId.trim(),
      address: config.brand.address.trim(),
    },
    data: {
      ...config.data,
      url: config.data.url.trim().replace(/\/+$/, ""),
      anonKey: config.data.anonKey.trim(),
    },
  };
}
