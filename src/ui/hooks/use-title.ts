import { useSeo } from "@/ui/seo/use-seo";

/** Título de la página. Pasa por `useSeo` para que los metadatos no se queden de la ruta anterior. */
export function useTitle(title?: string) {
  useSeo({ title });
}
