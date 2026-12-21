import { AA_NORMAL, contrastRatio, isHexColor } from "./contrast";

/**
 * Tema de la tienda. Es parte de los ajustes públicos (`shop_settings.theme` en Supabase,
 * `settings.theme` en la demo) y se aplica al arrancar como variables CSS sobre :root.
 * Si cambia la forma, sube `THEME_VERSION` y añade un paso a `MIGRATIONS`.
 */
export const THEME_VERSION = 1;

export type ThemeColors = {
  /** Fondo de la tienda. */
  paper: string;
  /** Texto principal. */
  ink: string;
  /** Texto secundario. */
  soft: string;
  /** Fondo de tarjetas y secciones suaves. */
  cream: string;
  /** Acento (botones y detalles). */
  accent: string;
  /** Color oscuro de cabecera de panel, enlaces y botones sólidos. */
  deep: string;
};

export const COLOR_KEYS = ["paper", "ink", "soft", "cream", "accent", "deep"] as const;

export const colorLabels: Record<(typeof COLOR_KEYS)[number], string> = {
  paper: "Fondo",
  ink: "Texto",
  soft: "Texto secundario",
  cream: "Fondo suave",
  accent: "Acento",
  deep: "Oscuro (enlaces y botones)",
};

export type FontPairId = "onest" | "editorial" | "clasica" | "moderna" | "humanista";

export type FontPair = {
  id: FontPairId;
  label: string;
  /** Titulares. */
  heading: string;
  /** Texto corrido. */
  body: string;
  /** Valor de `family` en la URL de Google Fonts (ya permitido por la CSP). */
  query: string;
};

export const FONT_PAIRS: readonly FontPair[] = [
  {
    id: "onest",
    label: "Onest + Plus Jakarta Sans",
    heading: "Onest",
    body: "Plus Jakarta Sans",
    query: "family=Onest:wght@400;500;600;700&family=Plus+Jakarta+Sans:ital,wght@0,400;0,500;0,600;1,400",
  },
  {
    id: "editorial",
    label: "Fraunces + Inter",
    heading: "Fraunces",
    body: "Inter",
    query: "family=Fraunces:wght@500;600;700&family=Inter:wght@400;500;600",
  },
  {
    id: "clasica",
    label: "Playfair Display + Source Sans 3",
    heading: "Playfair Display",
    body: "Source Sans 3",
    query: "family=Playfair+Display:wght@500;600;700&family=Source+Sans+3:wght@400;500;600",
  },
  {
    id: "moderna",
    label: "Space Grotesk + DM Sans",
    heading: "Space Grotesk",
    body: "DM Sans",
    query: "family=Space+Grotesk:wght@500;600;700&family=DM+Sans:wght@400;500;600",
  },
  {
    id: "humanista",
    label: "Lora + Nunito Sans",
    heading: "Lora",
    body: "Nunito Sans",
    query: "family=Lora:wght@500;600;700&family=Nunito+Sans:wght@400;600;700",
  },
];

export type RadiusId = "recto" | "suave" | "redondo";
export const RADII: Record<RadiusId, { label: string; card: string; panel: string; ficha: string }> = {
  recto: { label: "Recto", card: "4px", panel: "6px", ficha: "8px" },
  suave: { label: "Suave", card: "12px", panel: "16px", ficha: "20px" },
  redondo: { label: "Redondo", card: "20px", panel: "24px", ficha: "32px" },
};

export type HeaderVariant = "clasico" | "centrado" | "minimal";
export type FooterVariant = "completo" | "compacto" | "oscuro";

export const headerVariants: Record<HeaderVariant, string> = {
  clasico: "Clásica: marca a la izquierda, enlaces a la derecha",
  centrado: "Centrada: marca en el centro",
  minimal: "Mínima: sin borde y más aire",
};
export const footerVariants: Record<FooterVariant, string> = {
  completo: "Completo: tres columnas con novedades",
  compacto: "Compacto: una fila",
  oscuro: "Oscuro: fondo negro",
};

export type FooterLink = { label: string; url: string };

export type ThemeConfig = {
  version: number;
  colors: ThemeColors;
  fontPair: FontPairId;
  radius: RadiusId;
  header: HeaderVariant;
  footer: FooterVariant;
  /** Texto de la franja superior. Vacío = texto por defecto. */
  announcement: string;
  showAnnouncement: boolean;
  /** Enlaces extra en el pie (máximo 6). */
  footerLinks: FooterLink[];
};

export const MAX_FOOTER_LINKS = 6;
export const MAX_ANNOUNCEMENT = 140;

export function defaultTheme(): ThemeConfig {
  return {
    version: THEME_VERSION,
    colors: {
      paper: "#ffffff",
      ink: "#000000",
      soft: "#6b6b6b",
      cream: "#f5f5f5",
      accent: "#ff993e",
      deep: "#000000",
    },
    fontPair: "onest",
    radius: "redondo",
    header: "clasico",
    footer: "completo",
    announcement: "",
    showAnnouncement: true,
    footerLinks: [],
  };
}

export function fontPair(id: FontPairId): FontPair {
  return FONT_PAIRS.find((pair) => pair.id === id) ?? (FONT_PAIRS[0] as FontPair);
}

// ---------------------------------------------------------------------------
// Migración y validación
// ---------------------------------------------------------------------------

type Raw = Record<string, unknown>;

function isRecord(value: unknown): value is Raw {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** Cada entrada lleva el tema de la versión N a la N+1. Hoy solo existe la 1. */
const MIGRATIONS: Record<number, (raw: Raw) => Raw> = {};

export function isSafeLinkUrl(url: string): boolean {
  if (url.startsWith("/") && !url.startsWith("//")) return true;
  try {
    return new URL(url).protocol === "https:";
  } catch {
    return false;
  }
}

/**
 * Convierte cualquier cosa guardada en un tema válido de la versión actual.
 * Lo desconocido o roto se sustituye por el valor por defecto; una versión
 * más nueva que la de esta aplicación se ignora (tema por defecto).
 */
export function migrateTheme(input: unknown): ThemeConfig {
  const base = defaultTheme();
  if (!isRecord(input)) return base;
  let version = typeof input.version === "number" && Number.isInteger(input.version) ? input.version : 1;
  if (version < 1 || version > THEME_VERSION) return base;
  let raw: Raw = input;
  while (version < THEME_VERSION) {
    const step = MIGRATIONS[version];
    if (!step) return base;
    raw = step(raw);
    version += 1;
  }
  const colors = isRecord(raw.colors) ? raw.colors : {};
  const pick = (key: keyof ThemeColors): string => {
    const value = colors[key];
    return isHexColor(value) ? value.toLowerCase() : base.colors[key];
  };
  const links = Array.isArray(raw.footerLinks) ? raw.footerLinks : [];
  return {
    version: THEME_VERSION,
    colors: {
      paper: pick("paper"),
      ink: pick("ink"),
      soft: pick("soft"),
      cream: pick("cream"),
      accent: pick("accent"),
      deep: pick("deep"),
    },
    fontPair: FONT_PAIRS.some((pair) => pair.id === raw.fontPair) ? (raw.fontPair as FontPairId) : base.fontPair,
    radius: typeof raw.radius === "string" && raw.radius in RADII ? (raw.radius as RadiusId) : base.radius,
    header: typeof raw.header === "string" && raw.header in headerVariants ? (raw.header as HeaderVariant) : base.header,
    footer: typeof raw.footer === "string" && raw.footer in footerVariants ? (raw.footer as FooterVariant) : base.footer,
    announcement: typeof raw.announcement === "string" ? raw.announcement.slice(0, MAX_ANNOUNCEMENT) : "",
    showAnnouncement: raw.showAnnouncement !== false,
    footerLinks: links
      .filter((entry): entry is Raw => isRecord(entry))
      .map((entry) => ({
        label: typeof entry.label === "string" ? entry.label.trim().slice(0, 40) : "",
        url: typeof entry.url === "string" ? entry.url.trim() : "",
      }))
      .filter((entry) => entry.label && isSafeLinkUrl(entry.url))
      .slice(0, MAX_FOOTER_LINKS),
  };
}

export type ContrastCheck = { id: string; label: string; ratio: number; required: number; ok: boolean };

/** Parejas de colores que tienen que cumplir AA (4,5:1) para que el texto sea legible. */
export function contrastChecks(theme: ThemeConfig): ContrastCheck[] {
  const { colors } = theme;
  const pairs: Array<[string, string, string, string]> = [
    ["ink-paper", "Texto sobre el fondo", colors.ink, colors.paper],
    ["soft-paper", "Texto secundario sobre el fondo", colors.soft, colors.paper],
    ["soft-cream", "Texto secundario sobre el fondo suave", colors.soft, colors.cream],
    ["ink-cream", "Texto sobre el fondo suave", colors.ink, colors.cream],
    ["deep-paper", "Enlaces y botones oscuros sobre el fondo", colors.deep, colors.paper],
    ["ink-accent", "Texto sobre el acento", colors.ink, colors.accent],
    ["white-ink", "Texto blanco de los botones sólidos", "#ffffff", colors.ink],
    ["white-deep", "Texto blanco de la franja de anuncio y del pie oscuro", "#ffffff", colors.deep],
  ];
  return pairs.map(([id, label, fg, bg]) => {
    const ratio = contrastRatio(fg, bg);
    return { id, label, ratio, required: AA_NORMAL, ok: ratio >= AA_NORMAL };
  });
}

/** Mensajes de los pares que no llegan a AA. Lista vacía = el tema es accesible. */
export function themeContrastIssues(theme: ThemeConfig): string[] {
  return contrastChecks(theme)
    .filter((check) => !check.ok)
    .map((check) => `${check.label}: contraste ${check.ratio.toFixed(2)}:1 (mínimo ${check.required}:1).`);
}

export function themeProblem(theme: ThemeConfig): string | null {
  if (theme.announcement.length > MAX_ANNOUNCEMENT) return `El anuncio es demasiado largo (máximo ${MAX_ANNOUNCEMENT}).`;
  if (theme.footerLinks.length > MAX_FOOTER_LINKS) return `Máximo ${MAX_FOOTER_LINKS} enlaces en el pie.`;
  for (const link of theme.footerLinks) {
    if (!link.label.trim()) return "Cada enlace del pie necesita un texto.";
    if (!isSafeLinkUrl(link.url)) return `El enlace «${link.label}» tiene que empezar por / o por https://.`;
  }
  return null;
}

/** Variables CSS que se ponen sobre :root. */
export function themeCssVars(theme: ThemeConfig): Record<string, string> {
  const pair = fontPair(theme.fontPair);
  const radius = RADII[theme.radius];
  return {
    "--paper": theme.colors.paper,
    "--ink": theme.colors.ink,
    "--soft": theme.colors.soft,
    "--cream": theme.colors.cream,
    "--terra": theme.colors.accent,
    "--terra-deep": theme.colors.deep,
    "--font-serif": `"${pair.heading}", "Segoe UI", sans-serif`,
    "--font-sans": `"${pair.body}", "Segoe UI", sans-serif`,
    "--radius-card": radius.card,
    "--radius-panel": radius.panel,
    "--radius-ficha": radius.ficha,
  };
}

export function fontsUrl(theme: ThemeConfig): string {
  return `https://fonts.googleapis.com/css2?${fontPair(theme.fontPair).query}&display=swap`;
}
