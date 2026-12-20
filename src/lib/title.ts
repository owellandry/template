import { useEffect } from "react";
import { brand } from "./brand";

export function useTitle(title?: string) {
  useEffect(() => {
    document.title = title ? `${title} · ${brand.name}` : brand.name;
  }, [title]);
}
