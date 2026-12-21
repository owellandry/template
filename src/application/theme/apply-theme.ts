import { defaultTheme, fontsUrl, migrateTheme, themeCssVars, type ThemeConfig } from "@/domain/theme/theme";
import { THEME_CACHE_KEY } from "@/infrastructure/storage-keys";

/** Lo mínimo del documento que toca el tema (facilita probarlo sin navegador). */
export type ThemeTarget = {
  documentElement: {
    style: { setProperty(name: string, value: string): void; removeProperty(name: string): void };
    setAttribute(name: string, value: string): void;
  };
  getElementById(id: string): { setAttribute(name: string, value: string): void } | null;
  createElement(tag: "link"): { id: string; rel: string; href: string };
  head: { appendChild(node: unknown): unknown };
};

const FONT_LINK_ID = "casa-lote-theme-fonts";
const DEFAULT_FONTS = fontsUrl(defaultTheme());

/** Pone el tema como variables CSS sobre :root, carga la tipografía y marca las variantes de cabecera y pie. */
export function applyTheme(theme: ThemeConfig, doc: ThemeTarget = document as unknown as ThemeTarget): void {
  const root = doc.documentElement;
  for (const [name, value] of Object.entries(themeCssVars(theme))) root.style.setProperty(name, value);
  root.setAttribute("data-header", theme.header);
  root.setAttribute("data-footer", theme.footer);
  const href = fontsUrl(theme);
  // La tipografía de fábrica ya la carga index.html.
  if (href === DEFAULT_FONTS) return;
  const existing = doc.getElementById(FONT_LINK_ID);
  if (existing) {
    existing.setAttribute("href", href);
    return;
  }
  const link = doc.createElement("link");
  link.id = FONT_LINK_ID;
  link.rel = "stylesheet";
  link.href = href;
  doc.head.appendChild(link);
}

/** Guarda el tema para pintarlo ya en el próximo arranque, antes de que carguen los ajustes (evita el parpadeo). */
export function cacheTheme(theme: ThemeConfig, storage: Pick<Storage, "setItem"> | null = safeStorage()): void {
  try {
    storage?.setItem(THEME_CACHE_KEY, JSON.stringify(theme));
  } catch {
    // Sin almacenamiento: el tema se aplica igualmente al cargar los ajustes.
  }
}

export function readCachedTheme(storage: Pick<Storage, "getItem"> | null = safeStorage()): ThemeConfig | null {
  try {
    const raw = storage?.getItem(THEME_CACHE_KEY);
    return raw ? migrateTheme(JSON.parse(raw)) : null;
  } catch {
    return null;
  }
}

function safeStorage(): Storage | null {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null;
  }
}

/** Arranque: aplica el último tema conocido antes de pintar. */
export function applyCachedTheme(): void {
  const cached = readCachedTheme();
  if (cached) applyTheme(cached);
}
