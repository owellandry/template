/**
 * Consentimiento de cookies. Solo hay dos categorías: las necesarias (siempre
 * activas, no se preguntan) y las opcionales. Hoy la única opcional es la
 * analítica; el helper `hasConsent` es lo que tiene que consultar cualquier
 * código que quiera cargar algo no esencial.
 */
export const CONSENT_KEY = "casa-lote-consent";
/** Súbela cuando cambien las categorías para volver a preguntar. */
export const CONSENT_VERSION = 1;

export type ConsentCategory = "analytics";
export const CONSENT_CATEGORIES: readonly ConsentCategory[] = ["analytics"];

export type ConsentRecord = {
  version: number;
  decidedAt: string;
  choices: Record<ConsentCategory, boolean>;
};

export function acceptAll(now: Date = new Date()): ConsentRecord {
  return { version: CONSENT_VERSION, decidedAt: now.toISOString(), choices: { analytics: true } };
}

export function rejectAll(now: Date = new Date()): ConsentRecord {
  return { version: CONSENT_VERSION, decidedAt: now.toISOString(), choices: { analytics: false } };
}

export function customConsent(choices: Record<ConsentCategory, boolean>, now: Date = new Date()): ConsentRecord {
  return { version: CONSENT_VERSION, decidedAt: now.toISOString(), choices: { ...choices } };
}

/** Lee un registro guardado; devuelve null si no existe, está roto o es de otra versión. */
export function parseConsent(raw: string | null): ConsentRecord | null {
  if (!raw) return null;
  try {
    const value: unknown = JSON.parse(raw);
    if (typeof value !== "object" || value === null) return null;
    const record = value as { version?: unknown; decidedAt?: unknown; choices?: unknown };
    if (record.version !== CONSENT_VERSION || typeof record.decidedAt !== "string") return null;
    const choices = record.choices as { analytics?: unknown } | null;
    if (typeof choices !== "object" || choices === null) return null;
    return {
      version: CONSENT_VERSION,
      decidedAt: record.decidedAt,
      choices: { analytics: choices.analytics === true },
    };
  } catch {
    return null;
  }
}

export function consentGranted(record: ConsentRecord | null, category: ConsentCategory): boolean {
  return record?.choices[category] === true;
}
