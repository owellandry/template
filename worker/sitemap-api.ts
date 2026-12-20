import { buildSitemap, type SitemapProduct } from "./sitemap";
import type { RouteContext } from "./router";
import { anonClient } from "./supabase";

/** GET /sitemap.xml: productos visibles (clave anon) o solo rutas estáticas si no hay Supabase. */
export async function sitemapEndpoint(ctx: RouteContext): Promise<Response> {
  const base = (ctx.env.PUBLIC_URL || ctx.url.origin).replace(/\/+$/, "");
  let products: SitemapProduct[] = [];
  try {
    const db = await anonClient(ctx.env, ctx.fetchFn);
    if (db) {
      const rows = await db.select<{ slug: string; created_at: string }>(
        "products",
        "select=slug,created_at&active=eq.true&order=created_at.desc&limit=5000",
      );
      products = rows.map((row) => ({ slug: row.slug, lastmod: row.created_at }));
    }
  } catch {
    ctx.log.log("warn", "sitemap_products_failed");
  }
  return new Response(buildSitemap(base, products), {
    headers: { "content-type": "application/xml; charset=utf-8", "cache-control": "public, max-age=3600" },
  });
}
