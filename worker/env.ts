/** Lo mínimo que usamos de un namespace de KV (compatible con `KVNamespace`). */
export type KvStore = {
  get(key: string): Promise<string | null>;
  put(key: string, value: string, options?: { expirationTtl?: number }): Promise<void>;
  delete(key: string): Promise<void>;
};

/** Objeto de R2 leído: lo mínimo que usamos (compatible con `R2ObjectBody`). */
export type R2ObjectLike = {
  body: ReadableStream | null;
  httpEtag?: string;
  size?: number;
  httpMetadata?: { contentType?: string };
};

/** Bucket de R2: lo mínimo que usamos (compatible con `R2Bucket`). */
export type R2BucketLike = {
  get(key: string): Promise<R2ObjectLike | null>;
  put(
    key: string,
    value: ArrayBuffer | Uint8Array,
    options?: { httpMetadata?: { contentType?: string; cacheControl?: string } },
  ): Promise<unknown>;
  head(key: string): Promise<unknown | null>;
};

/** Productor de Cloudflare Queues (compatible con `Queue`). */
export type QueueProducer<T = unknown> = {
  send(message: T, options?: { delaySeconds?: number }): Promise<void>;
};

/** Binding de rate limit de Cloudflare (compatible con `RateLimit`). */
export type RateLimitBinding = {
  limit(options: { key: string }): Promise<{ success: boolean }>;
};

/** Binding de Workers AI: lo mínimo que usamos (compatible con `Ai`). Sin él, /api/search queda desactivado. */
export type AiBinding = {
  run(model: string, input: { text: string[] }): Promise<unknown>;
};

/** Mensaje que viaja por la cola de emails. */
export type EmailQueueMessage = { kind: "order-event"; event: unknown };

/** Bindings declarados en cloudflare.config.ts. Todos son opcionales: sin ellos, la función se desactiva. */
export type Env = {
  /** KV donde vive la instalación. */
  SETUP_KV?: KvStore;
  /** Secreto: sin él no se puede instalar en producción. */
  SETUP_TOKEN?: string;
  /** "true" solo con `vite dev`: habilita el reinicio de la instalación. */
  DEV_MODE?: string;

  /** URL pública de la tienda (para enlaces de emails y retorno de pago). Si falta, se usa el origen de la petición. */
  PUBLIC_URL?: string;
  /** Versión del despliegue (la ve /api/health). */
  APP_VERSION?: string;
  /** Entorno: "production", "staging"… (lo ve /api/health y Sentry). */
  ENVIRONMENT?: string;

  /** Supabase: si faltan, se leen de la instalación (KV). La clave anon es pública por diseño. */
  SUPABASE_URL?: string;
  SUPABASE_ANON_KEY?: string;
  /** Secreto: nunca sale del Worker. Sin él, pagos, emails y cron quedan desactivados. */
  SUPABASE_SERVICE_ROLE_KEY?: string;

  /** Secretos de Stripe. Sin ellos, /api/payments queda desactivado. */
  STRIPE_SECRET_KEY?: string;
  STRIPE_WEBHOOK_SECRET?: string;

  /** Emails: clave de Resend y remitente ("Tienda <pedidos@dominio.com>"). Sin clave, se escribe en consola. */
  RESEND_API_KEY?: string;
  MAIL_FROM?: string;
  /** Secreto compartido con el Database Webhook de Supabase para /api/emails/order-event. */
  EMAIL_WEBHOOK_SECRET?: string;
  EMAIL_QUEUE?: QueueProducer<EmailQueueMessage>;

  /** R2 para imágenes de producto. Sin binding, /api/images queda desactivado. */
  IMAGES?: R2BucketLike;

  /** DSN de Sentry (secreto). Sin él, los errores solo van a la consola. */
  SENTRY_DSN?: string;
  /** Token de Cloudflare Web Analytics (público); solo se carga con consentimiento. */
  CF_ANALYTICS_TOKEN?: string;

  /** Workers AI para la búsqueda semántica (opcional). */
  AI?: AiBinding;
  /** Modelo de embeddings de Workers AI; por defecto `@cf/baai/bge-m3` (multilingüe). */
  AI_EMBEDDING_MODEL?: string;

  /** Bindings de rate limit de Cloudflare; si faltan, se usa el limitador en memoria. */
  RL_SETUP?: RateLimitBinding;
  RL_PAYMENTS?: RateLimitBinding;
  RL_IMAGES?: RateLimitBinding;
  RL_EMAILS?: RateLimitBinding;
  RL_NEWSLETTER?: RateLimitBinding;
  RL_SEARCH?: RateLimitBinding;
};
