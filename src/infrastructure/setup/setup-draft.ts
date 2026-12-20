import { migrateSetup, type SetupConfig } from "@/domain/setup/setup-config";
import { SETUP_DRAFT_KEY } from "@/infrastructure/storage-keys";

export type SetupDraft = {
  /** Índice del paso en el que se quedó el asistente. */
  step: number;
  config: SetupConfig;
};

function storage(): Storage | null {
  try {
    if (typeof localStorage === "undefined") return null;
    return localStorage;
  } catch {
    return null;
  }
}

/**
 * El borrador guarda el progreso del asistente en este navegador. Nunca incluye
 * el token de instalación ni la clave del administrador.
 */
export function readDraft(): SetupDraft | null {
  const bin = storage();
  if (!bin) return null;
  try {
    const raw = bin.getItem(SETUP_DRAFT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { step?: unknown; config?: unknown } | null;
    const config = migrateSetup(parsed?.config);
    if (!config) return null;
    const step = typeof parsed?.step === "number" && Number.isInteger(parsed.step) ? Math.max(0, parsed.step) : 0;
    return { step, config: { ...config, completedAt: null } };
  } catch {
    return null;
  }
}

export function writeDraft(draft: SetupDraft): void {
  try {
    storage()?.setItem(SETUP_DRAFT_KEY, JSON.stringify(draft));
  } catch {
    // Sin espacio o en modo privado: el borrador es opcional.
  }
}

export function clearDraft(): void {
  storage()?.removeItem(SETUP_DRAFT_KEY);
}
