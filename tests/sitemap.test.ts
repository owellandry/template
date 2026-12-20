import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { buildSitemap, STATIC_PUBLIC_PATHS } from "@/domain/seo/sitemap";

describe("sitemap", () => {
  it("incluye las rutas públicas y los productos, sin barra doble", () => {
    const xml = buildSitemap("https://tienda.example/", [{ slug: "taza-verde" }]);
    assert.match(xml, /^<\?xml version="1.0" encoding="UTF-8"\?>/);
    assert.match(xml, /<loc>https:\/\/tienda\.example\/<\/loc>/);
    assert.match(xml, /<loc>https:\/\/tienda\.example\/producto\/taza-verde<\/loc>/);
    assert.match(xml, /<loc>https:\/\/tienda\.example\/legal\/privacidad<\/loc>/);
  });

  it("nunca publica /admin ni /setup", () => {
    const xml = buildSitemap("https://tienda.example", []);
    assert.doesNotMatch(xml, /\/admin|\/setup/);
    assert.equal(STATIC_PUBLIC_PATHS.some((path) => path.startsWith("/admin")), false);
  });

  it("escapa el XML, codifica el slug y valida lastmod", () => {
    const xml = buildSitemap("https://t.example", [
      { slug: "a&b", updatedAt: "2026-01-02T03:04:05Z" },
      { slug: "x", updatedAt: "no es fecha" },
    ]);
    assert.match(xml, /producto\/a%26b<\/loc><lastmod>2026-01-02T03:04:05.000Z<\/lastmod>/);
    assert.doesNotMatch(xml, /no es fecha/);
    const bad = buildSitemap("https://t.example?x=1&y=2", []);
    assert.match(bad, /&amp;/);
  });
});

describe("robots", () => {
  it("lista las rutas bloqueadas y un Sitemap absoluto", async () => {
    const { buildRobots } = await import("@/domain/seo/sitemap");
    const text = buildRobots("https://tienda.example/");
    assert.match(text, /Disallow: \/admin\nDisallow: \/setup\nDisallow: \/api\//);
    assert.match(text, /Sitemap: https:\/\/tienda\.example\/sitemap\.xml\n$/);
  });
});
