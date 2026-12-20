import type { ImageStorage } from "@/application/ports/image-storage";
import { MAX_DEMO_IMAGE_BYTES, imageFileProblem } from "@/domain/image/image";

function toBase64(bytes: Uint8Array): string {
  let binary = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

/**
 * Modo demo: la foto se guarda como data URL dentro de la propia pieza (localStorage),
 * así que el límite de tamaño es pequeño. Con Supabase se usa Storage.
 */
export function createDemoImageStorage(maxBytes = MAX_DEMO_IMAGE_BYTES): ImageStorage {
  return {
    async upload(file) {
      const problem = imageFileProblem(file, maxBytes);
      if (problem) throw new Error(problem);
      const bytes = new Uint8Array(await file.arrayBuffer());
      return `data:${file.type};base64,${toBase64(bytes)}`;
    },
  };
}
