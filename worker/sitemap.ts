/** Generación pura del sitemap. */

export type SitemapProduct = { slug: string; lastmod?: string };

export const STATIC_PATHS = ["/", "/catalogo", "/seguimiento"] as const;

function escapeXml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
}

function dateOnly(value: string | undefined): string | null {
  if (!value) return null;
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString().slice(0, 10);
}

export function buildSitemap(baseUrl: string, products: SitemapProduct[] = []): string {
  const base = baseUrl.replace(/\/+$/, "");
  const entries = [
    ...STATIC_PATHS.map((path) => ({ loc: `${base}${path === "/" ? "/" : path}`, lastmod: null as string | null })),
    ...products
      .filter((product) => /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(product.slug))
      .map((product) => ({ loc: `${base}/producto/${product.slug}`, lastmod: dateOnly(product.lastmod) })),
  ];
  const urls = entries
    .map((entry) => `  <url><loc>${escapeXml(entry.loc)}</loc>${entry.lastmod ? `<lastmod>${entry.lastmod}</lastmod>` : ""}</url>`)
    .join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`;
}
