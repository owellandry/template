import { useEffect } from "react";
import { useLocation } from "react-router-dom";
import { brand } from "@/domain/shared/brand";
import { serializeJsonLd } from "@/domain/seo/json-ld";
import { t } from "@/ui/i18n/i18n";

export type SeoInput = {
  title?: string;
  description?: string;
  /** Ruta canónica (por defecto, la actual). */
  path?: string;
  image?: string;
  type?: "website" | "product" | "article";
  noindex?: boolean;
  jsonLd?: Record<string, unknown> | null;
};

function setMeta(attr: "name" | "property", key: string, content: string | null): void {
  const selector = `meta[${attr}="${key}"]`;
  let element = document.head.querySelector<HTMLMetaElement>(selector);
  if (content === null) {
    element?.remove();
    return;
  }
  if (!element) {
    element = document.createElement("meta");
    element.setAttribute(attr, key);
    document.head.appendChild(element);
  }
  element.setAttribute("content", content);
}

function setCanonical(href: string): void {
  let element = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
  if (!element) {
    element = document.createElement("link");
    element.rel = "canonical";
    document.head.appendChild(element);
  }
  element.href = href;
}

const LD_ID = "seo-jsonld";

/** Mantiene un `<script type="application/ld+json">` con ese id mientras el componente esté montado. */
export function useJsonLd(id: string, data: Record<string, unknown> | null | undefined): void {
  const ld = data ? serializeJsonLd(data) : null;
  useEffect(() => {
    let script = document.getElementById(id);
    if (!ld) {
      script?.remove();
      return;
    }
    if (!script) {
      script = document.createElement("script");
      script.id = id;
      script.setAttribute("type", "application/ld+json");
      document.head.appendChild(script);
    }
    script.textContent = ld;
    return () => {
      document.getElementById(id)?.remove();
    };
  }, [id, ld]);
}

/** Título y metadatos por ruta: título, descripción, canonical, Open Graph, Twitter y JSON-LD. */
export function useSeo(input: SeoInput): void {
  const { pathname } = useLocation();
  const { title, description, path, image, type = "website", noindex, jsonLd } = input;
  useJsonLd(LD_ID, jsonLd);

  useEffect(() => {
    const fullTitle = title ? `${title} · ${brand.name}` : brand.name;
    const canonical = `${window.location.origin}${path ?? pathname}`;
    document.title = fullTitle;
    setCanonical(canonical);
    const summary = description ?? t("seo.defaultDescription");
    const hidden = noindex ?? /^\/(admin|setup)(\/|$)/.test(pathname);
    setMeta("name", "description", summary);
    setMeta("name", "robots", hidden ? "noindex, nofollow" : null);
    setMeta("property", "og:title", fullTitle);
    setMeta("property", "og:description", summary);
    setMeta("property", "og:type", type);
    setMeta("property", "og:url", canonical);
    setMeta("property", "og:site_name", brand.name);
    setMeta("property", "og:image", image ?? null);
    setMeta("name", "twitter:card", image ? "summary_large_image" : "summary");
    setMeta("name", "twitter:title", fullTitle);
    setMeta("name", "twitter:description", summary);
    setMeta("name", "twitter:image", image ?? null);
  }, [title, description, path, pathname, image, type, noindex]);
}
