import type { SetupRepository, SetupStatus, UpdateAuth } from "@/application/ports/setup-repository";
import { isSetupComplete, type SetupConfig } from "@/domain/setup/setup-config";
import { createLocalSetupRepository } from "./local-setup-repository";
import { createRemoteSetupRepository, fetchRemoteStatus } from "./remote-setup-repository";
import { clearDraft } from "./setup-draft";

let repository: SetupRepository | null = null;
let current: SetupStatus | null = null;

/**
 * Elige dónde vive la instalación. El Worker manda: si responde `/api/setup`,
 * la verdad está en el servidor. Si no hay Worker (o, en desarrollo, no tiene
 * KV), se usa localStorage.
 */
async function resolveRepository(): Promise<SetupRepository> {
  if (repository) return repository;
  const remote = await fetchRemoteStatus();
  if (remote && (remote.ready || !import.meta.env.DEV)) {
    repository = createRemoteSetupRepository(remote);
  } else if (remote) {
    repository = createLocalSetupRepository("El Worker no tiene KV enlazado: la instalación se guarda en este navegador.");
  } else {
    repository = createLocalSetupRepository();
  }
  return repository;
}

/** Carga el estado de la instalación. Hay que esperarlo antes de pintar la app. */
export async function loadSetup(): Promise<SetupStatus> {
  const repo = await resolveRepository();
  try {
    current = await repo.status();
  } catch {
    current = { source: repo.source, installed: false, ready: false, requiresToken: false, config: null };
  }
  return current;
}

export function setupStatus(): SetupStatus | null {
  return current;
}

/** Configuración instalada (sin ella, la tienda no existe). Síncrona tras `loadSetup()`. */
export function readSetup(): SetupConfig | null {
  return current?.config ?? null;
}

export function isInstalled(): boolean {
  return isSetupComplete(readSetup());
}

export async function verifySetupToken(token: string): Promise<void> {
  await (await resolveRepository()).verifyToken(token);
}

export async function installSetup(config: SetupConfig, token: string): Promise<SetupConfig> {
  const saved = await (await resolveRepository()).install(config, token);
  clearDraft();
  current = { ...(current ?? { source: "local", ready: true, requiresToken: false }), installed: true, config: saved };
  return saved;
}

/** Guarda cambios en la configuración instalada y devuelve la versión guardada. */
export async function updateSetup(config: SetupConfig, auth: UpdateAuth): Promise<SetupConfig> {
  const saved = await (await resolveRepository()).update(config, auth);
  current = current ? { ...current, config: saved } : null;
  return saved;
}

export async function resetSetup(): Promise<void> {
  await (await resolveRepository()).reset();
  clearDraft();
  current = current ? { ...current, installed: false, config: null } : null;
}
