import { useState } from "react";
import { useShop } from "@/application/shop/shop-context";
import { readSetup, setupStatus } from "@/infrastructure/setup/setup-store";
import type { SetupConfig } from "@/domain/setup/setup-config";

/**
 * Edición de la configuración instalada. En demo con Worker no hay usuarios que autenticar,
 * así que se pide el token de instalación; con Supabase basta la sesión de admin.
 */
export function useSetupEditor() {
  const { saveSetup, mode } = useShop();
  const [token, setToken] = useState("");
  const status = setupStatus();
  const needsToken = mode === "demo" && status?.source === "server" && status.requiresToken;

  /** `change` recibe la configuración instalada más reciente y devuelve la nueva. */
  async function save(change: (current: SetupConfig) => SetupConfig, confirmBackendChange = false): Promise<SetupConfig> {
    const current = readSetup();
    if (!current) throw new Error("La tienda todavía no está instalada.");
    if (needsToken && !token.trim()) throw new Error("Escribe el token de instalación para guardar.");
    return saveSetup(change(current), { token: needsToken ? token.trim() : undefined, confirmBackendChange });
  }

  return { config: readSetup(), needsToken, token, setToken, save };
}

export function TokenField({ token, onChange }: { token: string; onChange: (value: string) => void }) {
  return (
    <label className="field">
      <span>Token de instalación (SETUP_TOKEN)</span>
      <input type="password" autoComplete="off" value={token} onChange={(event) => onChange(event.target.value)} />
      <small className="muted">En la demo no hay cuentas: el Worker pide el mismo token que usaste al instalar.</small>
    </label>
  );
}
