/** Lo mínimo que usamos de un namespace de KV (compatible con `KVNamespace`). */
export type KvStore = {
  get(key: string): Promise<string | null>;
  put(key: string, value: string): Promise<void>;
  delete(key: string): Promise<void>;
};

/** Bindings declarados en cloudflare.config.ts. */
export type Env = {
  /** KV donde vive la instalación. */
  SETUP_KV?: KvStore;
  /** Secreto: sin él no se puede instalar en producción. */
  SETUP_TOKEN?: string;
  /** "true" solo con `vite dev`: habilita el reinicio de la instalación. */
  DEV_MODE?: string;
};
