export const IMAGE_TYPES = ["image/png", "image/jpeg", "image/webp", "image/gif"] as const;
export const MAX_IMAGES = 8;
/** Límite de la subida real (Supabase Storage). */
export const MAX_IMAGE_BYTES = 3 * 1024 * 1024;
/** Límite en modo demo: la foto se guarda como data URL en localStorage. */
export const MAX_DEMO_IMAGE_BYTES = 200 * 1024;

export type ImageFileInfo = { type: string; size: number };

/** Mensaje de error para un archivo que no se puede subir, o `null` si vale. */
export function imageFileProblem(file: ImageFileInfo, maxBytes: number): string | null {
  if (!(IMAGE_TYPES as readonly string[]).includes(file.type)) {
    return "Sube una imagen PNG, JPG, WebP o GIF.";
  }
  if (file.size <= 0) return "El archivo está vacío.";
  if (file.size > maxBytes) {
    const mb = maxBytes >= 1024 * 1024 ? `${(maxBytes / 1024 / 1024).toFixed(0)} MB` : `${Math.round(maxBytes / 1024)} KB`;
    return `La imagen pesa demasiado. El máximo es ${mb}.`;
  }
  return null;
}

export function extensionFor(type: string): string {
  if (type === "image/png") return "png";
  if (type === "image/webp") return "webp";
  if (type === "image/gif") return "gif";
  return "jpg";
}

/** Mueve un elemento de la lista una posición arriba (-1) o abajo (+1). */
export function moveItem<T>(list: T[], index: number, delta: -1 | 1): T[] {
  const target = index + delta;
  if (index < 0 || index >= list.length || target < 0 || target >= list.length) return list;
  const next = [...list];
  [next[index], next[target]] = [next[target], next[index]];
  return next;
}
