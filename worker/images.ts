/** Validación pura de imágenes subidas: tipo por firma binaria, tamaño y nombre con hash. */

export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

export type ImageType = { mime: string; ext: "jpg" | "png" | "webp" | "gif" };

const KEY_PATTERN = /^products\/[0-9a-f]{32}\.(jpg|png|webp|gif)$/;

function startsWith(bytes: Uint8Array, signature: number[], offset = 0): boolean {
  return signature.every((value, index) => bytes[offset + index] === value);
}

/** Detecta el tipo por los primeros bytes (no se fía del Content-Type del cliente). SVG se rechaza a propósito. */
export function detectImageType(bytes: Uint8Array): ImageType | null {
  if (startsWith(bytes, [0xff, 0xd8, 0xff])) return { mime: "image/jpeg", ext: "jpg" };
  if (startsWith(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return { mime: "image/png", ext: "png" };
  if (startsWith(bytes, [0x47, 0x49, 0x46, 0x38])) return { mime: "image/gif", ext: "gif" };
  if (startsWith(bytes, [0x52, 0x49, 0x46, 0x46]) && startsWith(bytes, [0x57, 0x45, 0x42, 0x50], 8)) {
    return { mime: "image/webp", ext: "webp" };
  }
  return null;
}

export type ImageCheck = { ok: true; type: ImageType } | { ok: false; status: number; error: string };

export function validateImage(bytes: Uint8Array): ImageCheck {
  if (bytes.byteLength === 0) return { ok: false, status: 400, error: "La imagen está vacía." };
  if (bytes.byteLength > MAX_IMAGE_BYTES) {
    return { ok: false, status: 413, error: "La imagen pesa más de 5 MB." };
  }
  const type = detectImageType(bytes);
  if (!type) return { ok: false, status: 415, error: "Formato no admitido. Usa JPG, PNG, WebP o GIF." };
  return { ok: true, type };
}

/** Nombre estable a partir del contenido: la misma imagen siempre da la misma clave. */
export async function imageKey(bytes: Uint8Array, type: ImageType): Promise<string> {
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes as BufferSource));
  const hex = [...digest.slice(0, 16)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
  return `products/${hex}.${type.ext}`;
}

export function isImageKey(key: string): boolean {
  return KEY_PATTERN.test(key);
}
