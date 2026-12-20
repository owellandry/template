/** Subida de imágenes de producto. Devuelve la URL pública que se guarda en la pieza. */
export type ImageStorage = {
  upload: (file: Blob & { name?: string }) => Promise<string>;
};
