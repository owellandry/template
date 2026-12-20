import type { Currency } from "@/domain/shared/shop";

export type ProductLdInput = {
  name: string;
  slug: string;
  description: string;
  imageUrl: string;
  priceCents: number;
  currency: Currency;
  sku?: string;
  category?: string;
  available: boolean;
  brandName: string;
};

function absolute(origin: string, path: string): string {
  if (/^https?:\/\//i.test(path)) return path;
  return `${origin.replace(/\/+$/, "")}${path.startsWith("/") ? "" : "/"}${path}`;
}

export function productJsonLd(input: ProductLdInput, origin: string): Record<string, unknown> {
  const url = absolute(origin, `/producto/${input.slug}`);
  return {
    "@context": "https://schema.org",
    "@type": "Product",
    name: input.name,
    description: input.description,
    ...(input.imageUrl ? { image: [absolute(origin, input.imageUrl)] } : {}),
    ...(input.sku ? { sku: input.sku } : {}),
    ...(input.category ? { category: input.category } : {}),
    brand: { "@type": "Brand", name: input.brandName },
    offers: {
      "@type": "Offer",
      url,
      price: (input.priceCents / 100).toFixed(2),
      priceCurrency: input.currency,
      availability: input.available ? "https://schema.org/InStock" : "https://schema.org/OutOfStock",
    },
  };
}

export function organizationJsonLd(
  input: { name: string; email: string; legalName?: string },
  origin: string,
): Record<string, unknown> {
  return {
    "@context": "https://schema.org",
    "@type": "Organization",
    name: input.name,
    ...(input.legalName ? { legalName: input.legalName } : {}),
    url: origin.replace(/\/+$/, ""),
    email: input.email,
  };
}

/** Serializa para un `<script type="application/ld+json">`, sin permitir cerrar la etiqueta. */
export function serializeJsonLd(data: Record<string, unknown>): string {
  return JSON.stringify(data).replace(/</g, "\\u003c");
}
