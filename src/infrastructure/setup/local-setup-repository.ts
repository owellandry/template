import { SetupError, type SetupRepository, type SetupStatus, type UpdateAuth } from "@/application/ports/setup-repository";
import {
  isSetupComplete,
  migrateSetup,
  normalizeSetup,
  setupProblem,
  SETUP_VERSION,
  backendChanged,
  type SetupConfig,
} from "@/domain/setup/setup-config";
import { SETUP_KEY } from "@/infrastructure/storage-keys";

function storage(): Storage | null {
  try {
    if (typeof localStorage === "undefined") return null;
    return localStorage;
  } catch {
    return null;
  }
}

function read(): SetupConfig | null {
  const bin = storage();
  if (!bin) return null;
  try {
    const raw = bin.getItem(SETUP_KEY);
    return raw ? migrateSetup(JSON.parse(raw)) : null;
  } catch {
    return null;
  }
}

/**
 * Plan B sin Worker (desarrollo con `vite` a secas o un hosting estático):
 * la instalación vive en localStorage y, por tanto, solo en este navegador.
 */
export function createLocalSetupRepository(message?: string): SetupRepository {
  return {
    source: "local",
    async status(): Promise<SetupStatus> {
      const config = read();
      return {
        source: "local",
        installed: isSetupComplete(config),
        ready: storage() !== null,
        requiresToken: false,
        config: isSetupComplete(config) ? config : null,
        message,
      };
    },
    async verifyToken() {
      // Sin Worker no hay token que comprobar.
    },
    async install(config) {
      if (isSetupComplete(read())) throw new SetupError("La tienda ya está instalada.", 409);
      const problem = setupProblem(config);
      if (problem) throw new SetupError(problem, 400);
      const bin = storage();
      if (!bin) throw new SetupError("Este navegador no deja guardar la instalación.");
      const saved: SetupConfig = {
        ...config,
        version: SETUP_VERSION,
        completedAt: new Date().toISOString(),
      };
      bin.setItem(SETUP_KEY, JSON.stringify(saved));
      return saved;
    },
    async reset() {
      storage()?.removeItem(SETUP_KEY);
    },
    async update(config: SetupConfig, auth: UpdateAuth) {
      const installed = read();
      if (!installed || !isSetupComplete(installed)) throw new SetupError("La tienda todavía no está instalada.", 409);
      const next = normalizeSetup({ ...config, version: SETUP_VERSION });
      const problem = setupProblem(next);
      if (problem) throw new SetupError(problem, 400);
      if (backendChanged(installed, next) && auth.confirmBackendChange !== true) {
        throw new SetupError("Cambiar el backend necesita confirmación explícita.", 409);
      }
      const bin = storage();
      if (!bin) throw new SetupError("Este navegador no deja guardar la configuración.");
      const saved: SetupConfig = { ...next, completedAt: installed.completedAt };
      bin.setItem(SETUP_KEY, JSON.stringify(saved));
      return saved;
    },
  };
}
