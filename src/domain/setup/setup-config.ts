import { brand } from "@/domain/shared/brand";

export const SETUP_VERSION = 1;

export type DataMode = "demo" | "supabase";

export type BrandSettings = {
  name: string;
  supportEmail: string;
  bankHolder: string;
  bankIban: string;
};

export type DataSettings = {
  mode: DataMode;
  url: string;
  anonKey: string;
};

export type SetupConfig = {
  version: number;
  completedAt: string | null;
  brand: BrandSettings;
  data: DataSettings;
};

export function defaultSetupConfig(): SetupConfig {
  return {
    version: SETUP_VERSION,
    completedAt: null,
    brand: { ...brand },
    data: { mode: "demo", url: "", anonKey: "" },
  };
}

export function isSetupComplete(config: SetupConfig | null): boolean {
  return !!config && config.version === SETUP_VERSION && !!config.completedAt;
}

export function brandProblem(value: BrandSettings): string | null {
  if (value.name.trim().length < 2) return "Escribe el nombre de la tienda.";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.supportEmail.trim())) {
    return "El correo de soporte no es válido.";
  }
  if (value.bankIban.trim().length < 4) return "Escribe el IBAN o déjalo con el valor de ejemplo.";
  return null;
}

export function dataProblem(value: DataSettings): string | null {
  if (value.mode === "demo") return null;
  const url = value.url.trim();
  const key = value.anonKey.trim();
  if (!url.startsWith("https://")) return "La URL del proyecto tiene que empezar por https://";
  if (key.length < 20) return "Falta la clave anon del proyecto.";
  return null;
}
