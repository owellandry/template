export type SitemapProduct = { slug: string; updatedAt?: string };

/** Rutas públicas indexables (sin /admin ni /setup). */
export const STATIC_PUBLIC_PATHS: readonly string[] = [
  "/",
  "/catalogo",
  "/seguimiento",
  "/legal/terminos",
  "/legal/privacidad",
  "/legal/cookies",
  "/legal/aviso-legal",
  "/legal/devoluciones",
];

/** Rutas que no se indexan: coinciden con las del `robots.txt`. */
export const DISALLOWED_PATHS: readonly string[] = ["/admin", "/setup", "/api/"];

/** `robots.txt` con la línea `Sitemap:` absoluta (el protocolo la exige absoluta). */
export function buildRobots(origin: string): string {
  const base = origin.replace(/\/+$/, "");
  const lines = ["User-agent: *", ...DISALLOWED_PATHS.map((path) => `Disallow: ${path}`), "Allow: /", "", `Sitemap: ${base}/sitemap.xml`];
  return `${lines.join("\n")}\n`;
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

/** Genera el XML del sitemap. `origin` es, por ejemplo, `https://mitienda.com`. */
export function buildSitemap(origin: string, products: readonly SitemapProduct[]): string {
  const base = origin.replace(/\/+$/, "");
  const entries: string[] = [];
  const add = (path: string, lastmod?: string) => {
    const last = lastmod && !Number.isNaN(Date.parse(lastmod)) ? new Date(lastmod).toISOString() : null;
    entries.push(
      `  <url><loc>${escapeXml(base + path)}</loc>${last ? `<lastmod>${last}</lastmod>` : ""}</url>`,
    );
  };
  for (const path of STATIC_PUBLIC_PATHS) add(path);
  for (const product of products) add(`/producto/${encodeURIComponent(product.slug)}`, product.updatedAt);
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${entries.join("\n")}\n</urlset>\n`;
}
