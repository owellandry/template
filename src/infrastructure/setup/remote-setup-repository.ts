import { SetupError, type SetupRepository, type SetupStatus, type UpdateAuth } from "@/application/ports/setup-repository";
import { migrateSetup, type SetupConfig } from "@/domain/setup/setup-config";

type Fetch = typeof fetch;

type StatusBody = {
  installed: boolean;
  ready: boolean;
  requiresToken: boolean;
  config: unknown;
  message?: string;
};

function isStatusBody(value: unknown): value is StatusBody {
  if (typeof value !== "object" || value === null) return false;
  const body = value as Record<string, unknown>;
  return (
    body.service === "casa-lote-setup" &&
    typeof body.installed === "boolean" &&
    typeof body.ready === "boolean" &&
    typeof body.requiresToken === "boolean"
  );
}

async function errorFrom(response: Response): Promise<SetupError> {
  let message = "No pude completar la operación con el servidor.";
  try {
    const body = (await response.json()) as { error?: unknown };
    if (typeof body.error === "string") message = body.error;
  } catch {
    // La respuesta no era JSON: nos quedamos con el mensaje genérico.
  }
  return new SetupError(message, response.status);
}

/** El Worker existe pero no pudo responder (límite de peticiones o error del servidor). */
export class SetupUnavailableError extends Error {
  constructor(readonly status: number) {
    super("No pude consultar la instalación en el servidor. Vuelve a probar en unos segundos.");
    this.name = "SetupUnavailableError";
  }
}

type Sleep = (ms: number) => Promise<void>;
const wait: Sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const RETRY_DELAYS_MS = [400, 1200];

/**
 * Lee el estado público de la instalación en el Worker. Devuelve null si no hay
 * Worker (la ruta devuelve el index.html de la SPA o falla la red). Si el Worker
 * responde con un error JSON (429 o 5xx), reintenta y, si sigue fallando, lanza
 * `SetupUnavailableError`: un fallo pasajero no debe hacer creer que no hay Worker
 * y enseñar el instalador local.
 */
export async function fetchRemoteStatus(fetchImpl: Fetch = fetch, sleep: Sleep = wait): Promise<SetupStatus | null> {
  for (let attempt = 0; ; attempt += 1) {
    let response: Response;
    try {
      response = await fetchImpl("/api/setup", { headers: { accept: "application/json" } });
    } catch {
      return null;
    }
    const isJson = (response.headers.get("content-type") ?? "").includes("json");
    if (!isJson) return null;
    if (!response.ok && (response.status === 429 || response.status >= 500)) {
      const delay = RETRY_DELAYS_MS[attempt];
      if (delay === undefined) throw new SetupUnavailableError(response.status);
      await sleep(delay);
      continue;
    }
    let body: unknown;
    try {
      body = await response.json();
    } catch {
      return null;
    }
    if (!isStatusBody(body)) return null;
    const config = body.installed ? migrateSetup(body.config) : null;
    return {
      source: "server",
      installed: body.installed && config !== null,
      ready: body.ready,
      requiresToken: body.requiresToken,
      config,
      message: body.message,
    };
  }
}

async function post(path: string, body: unknown, fetchImpl: Fetch): Promise<Response> {
  let response: Response;
  try {
    response = await fetchImpl(path, {
      method: "POST",
      headers: { "content-type": "application/json", accept: "application/json" },
      body: JSON.stringify(body),
    });
  } catch {
    throw new SetupError("No pude hablar con el servidor. Revisa tu conexión y vuelve a probar.");
  }
  if (!response.ok) throw await errorFrom(response);
  return response;
}

export function createRemoteSetupRepository(initial: SetupStatus, fetchImpl: Fetch = fetch): SetupRepository {
  return {
    source: "server",
    async status() {
      return (await fetchRemoteStatus(fetchImpl)) ?? initial;
    },
    async verifyToken(token) {
      await post("/api/setup/verify", { token }, fetchImpl);
    },
    async install(config: SetupConfig, token: string) {
      const response = await post("/api/setup", { token, config }, fetchImpl);
      const body = (await response.json()) as { config?: unknown };
      const saved = migrateSetup(body.config);
      if (!saved) throw new SetupError("El servidor guardó la instalación, pero no entendí su respuesta.");
      return saved;
    },
    async reset() {
      await post("/api/setup/reset", {}, fetchImpl);
    },
    async update(config: SetupConfig, auth: UpdateAuth) {
      let response: Response;
      try {
        response = await fetchImpl("/api/setup/config", {
          method: "PUT",
          headers: {
            "content-type": "application/json",
            accept: "application/json",
            ...(auth.jwt ? { authorization: `Bearer ${auth.jwt}` } : {}),
          },
          body: JSON.stringify({
            config,
            token: auth.token,
            confirmBackendChange: auth.confirmBackendChange === true,
          }),
        });
      } catch {
        throw new SetupError("No pude hablar con el servidor. Revisa tu conexión y vuelve a probar.");
      }
      if (!response.ok) throw await errorFrom(response);
      const body = (await response.json()) as { config?: unknown };
      const saved = migrateSetup(body.config);
      if (!saved) throw new SetupError("El servidor guardó los cambios, pero no entendí su respuesta.");
      return saved;
    },
  };
}
