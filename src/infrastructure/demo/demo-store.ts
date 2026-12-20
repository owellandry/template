import type { SeedMode } from "@/domain/setup/setup-config";
import { migrateDemoDb } from "./demo-migrate";
import { freshDb, type DemoDb } from "./seed";
import { DEMO_DB_KEY } from "@/infrastructure/storage-keys";
import { readSetup } from "@/infrastructure/setup/setup-store";

/** Semilla elegida en /setup: piezas de ejemplo o tienda vacía. */
export function currentSeed(): SeedMode {
  return readSetup()?.data.seed ?? "ejemplo";
}

export type DemoStore = {
  read: () => DemoDb;
  write: (next: DemoDb) => void;
};

function memoryStore(): DemoStore {
  let db = freshDb(currentSeed());
  return {
    read: () => db,
    write: (next: DemoDb) => {
      db = next;
    },
  };
}

export function openStorage(): Storage | null {
  try {
    if (typeof localStorage === "undefined") return null;
    localStorage.setItem("__casa_lote", "1");
    localStorage.removeItem("__casa_lote");
    return localStorage;
  } catch {
    return null;
  }
}

function browserStore(): DemoStore | null {
  const storage = openStorage();
  if (!storage) return null;
  return {
    read(): DemoDb {
      const raw = storage.getItem(DEMO_DB_KEY);
      if (!raw) {
        const fresh = freshDb(currentSeed());
        storage.setItem(DEMO_DB_KEY, JSON.stringify(fresh));
        return fresh;
      }
      try {
        const parsed: unknown = JSON.parse(raw);
        const migrated = migrateDemoDb(parsed);
        if (!migrated) {
          const fresh = freshDb(currentSeed());
          storage.setItem(DEMO_DB_KEY, JSON.stringify(fresh));
          return fresh;
        }
        if ((parsed as { version?: number }).version !== migrated.version) {
          storage.setItem(DEMO_DB_KEY, JSON.stringify(migrated));
        }
        return migrated;
      } catch {
        const fresh = freshDb(currentSeed());
        storage.setItem(DEMO_DB_KEY, JSON.stringify(fresh));
        return fresh;
      }
    },
    write(next: DemoDb) {
      storage.setItem(DEMO_DB_KEY, JSON.stringify(next));
    },
  };
}

export function createDemoStore(): DemoStore {
  return browserStore() ?? memoryStore();
}
