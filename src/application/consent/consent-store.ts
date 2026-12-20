import {
  CONSENT_KEY,
  consentGranted,
  parseConsent,
  type ConsentCategory,
  type ConsentRecord,
} from "@/domain/consent/consent";

type Listener = () => void;
const listeners = new Set<Listener>();

function storage(): Storage | null {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null;
  }
}

export function readConsent(): ConsentRecord | null {
  return parseConsent(storage()?.getItem(CONSENT_KEY) ?? null);
}

export function saveConsent(record: ConsentRecord): void {
  try {
    storage()?.setItem(CONSENT_KEY, JSON.stringify(record));
  } catch {
    // Sin almacenamiento: la elección vale solo para esta visita.
  }
  for (const listener of listeners) listener();
}

export function clearConsent(): void {
  try {
    storage()?.removeItem(CONSENT_KEY);
  } catch {
    // Nada que borrar.
  }
  for (const listener of listeners) listener();
}

export function subscribeConsent(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Sin decisión guardada, o con una versión antigua, no hay consentimiento. */
export function hasConsent(category: ConsentCategory): boolean {
  return consentGranted(readConsent(), category);
}
