import {
  defaultSetupConfig,
  isSetupComplete,
  SETUP_VERSION,
  type SetupConfig,
} from "@/domain/setup/setup-config";

const SETUP_KEY = "casa-lote-setup";

function storage(): Storage | null {
  try {
    if (typeof localStorage === "undefined") return null;
    return localStorage;
  } catch {
    return null;
  }
}

export function readSetup(): SetupConfig | null {
  const bin = storage();
  if (!bin) return null;
  try {
    const raw = bin.getItem(SETUP_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<SetupConfig> | null;
    if (!parsed || parsed.version !== SETUP_VERSION) return null;
    const base = defaultSetupConfig();
    return {
      ...base,
      ...parsed,
      brand: { ...base.brand, ...parsed.brand },
      data: { ...base.data, ...parsed.data },
    };
  } catch {
    return null;
  }
}

export function writeSetup(config: SetupConfig): void {
  storage()?.setItem(SETUP_KEY, JSON.stringify(config));
}

export function clearSetup(): void {
  storage()?.removeItem(SETUP_KEY);
}

export function isInstalled(): boolean {
  return isSetupComplete(readSetup());
}
