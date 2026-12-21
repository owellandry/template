/** Convierte textos en vectores. Los adaptadores (Workers AI, un doble de tests…) viven fuera del dominio. */
export type EmbeddingProvider = {
  /** Un vector por texto, en el mismo orden. Lanza si el servicio falla. */
  embed: (texts: string[]) => Promise<number[][]>;
};
