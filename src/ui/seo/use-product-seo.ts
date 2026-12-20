import { brand } from "@/domain/shared/brand";
import { shop } from "@/domain/shared/shop";
import { productJsonLd } from "@/domain/seo/json-ld";
import { useSeo } from "./use-seo";

type ProductSeoInput = {
  name: string;
  slug: string;
  description: string;
  imageUrl: string;
  priceCents: number;
  supplierSku?: string;
  category?: string;
  supplierStock?: string;
};

/** Metadatos y JSON-LD de una ficha de producto. Admite `undefined` mientras carga. */
export function useProductSeo(product: ProductSeoInput | undefined, fallbackTitle = "Pieza"): void {
  useSeo({
    title: product?.name ?? fallbackTitle,
    description: product?.description.slice(0, 160),
    image: product?.imageUrl || undefined,
    type: "product",
    noindex: !product,
    jsonLd: product
      ? productJsonLd(
          {
            name: product.name,
            slug: product.slug,
            description: product.description,
            imageUrl: product.imageUrl,
            priceCents: product.priceCents,
            currency: shop.currency,
            sku: product.supplierSku,
            category: product.category,
            available: product.supplierStock !== "agotado",
            brandName: brand.name,
          },
          window.location.origin,
        )
      : null,
  });
}
