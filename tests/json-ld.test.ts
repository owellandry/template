import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { organizationJsonLd, productJsonLd, serializeJsonLd } from "@/domain/seo/json-ld";

const base = {
  name: "Taza",
  slug: "taza",
  description: "Una taza",
  imageUrl: "/img/taza.jpg",
  priceCents: 1850,
  currency: "EUR" as const,
  available: true,
  brandName: "Casa Lote",
};

describe("JSON-LD", () => {
  it("describe el producto con precio, moneda y disponibilidad", () => {
    const ld = productJsonLd(base, "https://t.example/") as {
      "@type": string;
      image: string[];
      offers: { price: string; priceCurrency: string; availability: string; url: string };
    };
    assert.equal(ld["@type"], "Product");
    assert.equal(ld.offers.price, "18.50");
    assert.equal(ld.offers.priceCurrency, "EUR");
    assert.equal(ld.offers.availability, "https://schema.org/InStock");
    assert.equal(ld.offers.url, "https://t.example/producto/taza");
    assert.deepEqual(ld.image, ["https://t.example/img/taza.jpg"]);
  });

  it("marca agotado y respeta imágenes absolutas", () => {
    const ld = productJsonLd({ ...base, available: false, imageUrl: "https://cdn.example/a.jpg" }, "https://t.example") as {
      image: string[];
      offers: { availability: string };
    };
    assert.equal(ld.offers.availability, "https://schema.org/OutOfStock");
    assert.deepEqual(ld.image, ["https://cdn.example/a.jpg"]);
  });

  it("describe la organización", () => {
    const ld = organizationJsonLd({ name: "Casa Lote", email: "a@b.es", legalName: "Casa Lote SL" }, "https://t.example/");
    assert.equal(ld["@type"], "Organization");
    assert.equal(ld.url, "https://t.example");
    assert.equal(ld.legalName, "Casa Lote SL");
  });

  it("no deja cerrar la etiqueta script", () => {
    const out = serializeJsonLd({ name: "</script><b>" });
    assert.doesNotMatch(out, /<\/script>/);
    assert.deepEqual(JSON.parse(out), { name: "</script><b>" });
  });
});
