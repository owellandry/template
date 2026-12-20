import type { Env } from "./env";

/** Puerto de monitorización de errores. */
export type ErrorReporter = {
  capture(error: unknown, context?: Record<string, string>): Promise<void>;
};

export const consoleReporter: ErrorReporter = {
  async capture(error, context = {}) {
    console.error(
      JSON.stringify({
        level: "error",
        event: "exception",
        message: error instanceof Error ? error.message : String(error),
        ...context,
      }),
    );
  },
};

export type SentryDsn = { endpoint: string; publicKey: string };

/** Descompone un DSN `https://<clave>@<host>/<proyecto>` en el endpoint de envelope. */
export function parseSentryDsn(dsn: string): SentryDsn | null {
  try {
    const url = new URL(dsn);
    const projectId = url.pathname.replace(/^\/+|\/+$/g, "");
    if (!url.username || !projectId || !/^[\w-]+$/.test(projectId)) return null;
    return { endpoint: `${url.protocol}//${url.host}/api/${projectId}/envelope/`, publicKey: url.username };
  } catch {
    return null;
  }
}

/** Adaptador de Sentry por fetch (sin SDK). No envía mensajes de usuario ni IP. */
export function createSentryReporter(
  dsn: string,
  options: { fetchFn?: typeof fetch; environment?: string; release?: string; now?: () => Date; id?: () => string } = {},
): ErrorReporter {
  const parsed = parseSentryDsn(dsn);
  if (!parsed) return consoleReporter;
  const fetchFn = options.fetchFn ?? fetch;
  const now = options.now ?? (() => new Date());
  const newId = options.id ?? (() => crypto.randomUUID().replaceAll("-", ""));
  return {
    async capture(error, context = {}) {
      const err = error instanceof Error ? error : new Error(String(error));
      const eventId = newId();
      const sentAt = now().toISOString();
      const event = {
        event_id: eventId,
        timestamp: sentAt,
        platform: "javascript",
        level: "error",
        environment: options.environment ?? "production",
        release: options.release,
        server_name: "casa-lote-worker",
        tags: context,
        exception: { values: [{ type: err.name, value: err.message, stacktrace: { frames: [] } }] },
      };
      const envelope = [
        JSON.stringify({ event_id: eventId, sent_at: sentAt, dsn }),
        JSON.stringify({ type: "event" }),
        JSON.stringify(event),
      ].join("\n");
      try {
        await fetchFn(parsed.endpoint, {
          method: "POST",
          headers: {
            "content-type": "application/x-sentry-envelope",
            "x-sentry-auth": `Sentry sentry_version=7, sentry_client=casa-lote/1.0, sentry_key=${parsed.publicKey}`,
          },
          body: envelope,
        });
      } catch {
        await consoleReporter.capture(err, context);
      }
    },
  };
}

export function reporterFor(env: Env, fetchFn?: typeof fetch): ErrorReporter {
  if (!env.SENTRY_DSN) return consoleReporter;
  return createSentryReporter(env.SENTRY_DSN, {
    fetchFn,
    environment: env.ENVIRONMENT,
    release: env.APP_VERSION,
  });
}
