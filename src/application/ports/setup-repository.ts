import type { SetupConfig } from "@/domain/setup/setup-config";

export type SetupSource = "server" | "local";

export type SetupStatus = {
  source: SetupSource;
  installed: boolean;
  /** El almacén está listo para instalar (en el servidor: KV enlazado y token configurado). */
  ready: boolean;
  /** La instalación exige el token de instalación (secreto `SETUP_TOKEN` del Worker). */
  requiresToken: boolean;
  /** Configuración pública guardada; null si aún no hay instalación. */
  config: SetupConfig | null;
  /** Aviso para mostrar cuando `ready` es false. */
  message?: string;
};

/** Cómo se identifica quien edita la configuración ya instalada. */
export type UpdateAuth = {
  /** JWT de la sesión de admin de Supabase. */
  jwt?: string | null;
  /** Token de instalación (modo demo con Worker, donde no hay usuarios). */
  token?: string;
  /** Hace falta para cambiar el modo de datos, la URL o la clave. */
  confirmBackendChange?: boolean;
};

export class SetupError extends Error {
  constructor(
    message: string,
    readonly status: number = 0,
  ) {
    super(message);
    this.name = "SetupError";
  }
}

/** Dónde se guarda la instalación: en el Worker (KV) o, sin él, en este navegador. */
export interface SetupRepository {
  readonly source: SetupSource;
  status(): Promise<SetupStatus>;
  verifyToken(token: string): Promise<void>;
  install(config: SetupConfig, token: string): Promise<SetupConfig>;
  reset(): Promise<void>;
  /** Edita la configuración instalada (marca, envío, moneda, pagos). Nunca cambia el backend sin confirmación. */
  update(config: SetupConfig, auth: UpdateAuth): Promise<SetupConfig>;
}
