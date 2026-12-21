import type { ImageStorage } from "@/application/ports/image-storage";
import { MAX_IMAGE_BYTES, imageFileProblem } from "@/domain/image/image";

type Fetch = typeof fetch;

export type WorkerImageOptions = {
  /** JWT de la sesión del admin (Supabase). Sin él no se puede subir. */
  getToken: () => Promise<string | null>;
  fetchImpl?: Fetch;
  /** Origen para convertir `/images/…` en una URL absoluta (la ficha solo acepta http/https). */
  origin?: string;
};

/** Estados con los que el Worker dice «no tengo R2 aquí»: se cae a Supabase Storage. */
const UNAVAILABLE = new Set([404, 405, 501, 502, 503]);

class R2Unavailable extends Error {}

/**
 * Sube a R2 a través de `POST /api/images` del Worker. Lanza `R2Unavailable` si no hay
 * Worker o R2 no está activado; el resto de fallos (sesión, tamaño, formato) llegan al usuario.
 */
function createR2Storage(options: WorkerImageOptions): ImageStorage {
  const fetchImpl = options.fetchImpl ?? fetch;
  return {
    async upload(file) {
      const problem = imageFileProblem(file, MAX_IMAGE_BYTES);
      if (problem) throw new Error(problem);
      const token = await options.getToken();
      if (!token) throw new R2Unavailable("Sin sesión para el Worker.");
      let response: Response;
      try {
        response = await fetchImpl("/api/images", {
          method: "POST",
          headers: { authorization: `Bearer ${token}`, "content-type": file.type },
          body: file,
        });
      } catch {
        throw new R2Unavailable("No hay Worker.");
      }
      if (UNAVAILABLE.has(response.status)) throw new R2Unavailable("R2 no está activado.");
      let body: { url?: unknown; error?: unknown } = {};
      try {
        body = (await response.json()) as typeof body;
      } catch {
        throw new R2Unavailable("El Worker no respondió con JSON.");
      }
      if (!response.ok) {
        throw new Error(typeof body.error === "string" ? body.error : "No pude subir la imagen.");
      }
      if (typeof body.url !== "string") throw new R2Unavailable("Respuesta inesperada del Worker.");
      const origin = options.origin ?? (typeof location === "undefined" ? "" : location.origin);
      return origin ? new URL(body.url, origin).toString() : body.url;
    },
  };
}

/**
 * Prueba R2 primero y, si no está disponible, usa el almacenamiento de respaldo.
 * Cuando R2 dice que no está, no vuelve a probar en esta sesión.
 */
export function createImageStorageWithR2(fallback: ImageStorage, options: WorkerImageOptions): ImageStorage {
  const r2 = createR2Storage(options);
  let unavailable = false;
  return {
    async upload(file) {
      if (unavailable) return fallback.upload(file);
      try {
        return await r2.upload(file);
      } catch (error) {
        if (!(error instanceof R2Unavailable)) throw error;
        unavailable = true;
        return fallback.upload(file);
      }
    },
  };
}
