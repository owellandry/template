import { useEffect, useMemo, useState } from "react";
import { boughtTogether, type TogetherEntry } from "@/domain/catalog/recommend";
import type { Product } from "@/domain/product/product";
import { createRecommendationSource } from "@/infrastructure/recommendations";
import { ProductCard } from "@/ui/components/visuals";

/** «Se compran juntos»: piezas que otros clientes han llevado en el mismo pedido. No sale si no hay datos. */
export function BoughtTogether({ product, products }: { product: Product; products: Product[] }) {
  const [entries, setEntries] = useState<TogetherEntry[]>([]);
  const productId = product.id;

  useEffect(() => {
    let live = true;
    setEntries([]);
    void createRecommendationSource()
      .boughtTogether(productId)
      .then(
        (found) => live && setEntries(found),
        () => live && setEntries([]),
      );
    return () => {
      live = false;
    };
  }, [productId]);

  const items = useMemo(() => boughtTogether(entries, products, productId), [entries, products, productId]);
  if (items.length === 0) return null;
  return (
    <section aria-labelledby="se-compran-juntos">
      <h2 id="se-compran-juntos">Se compran juntos</h2>
      <div className="mini-row">
        {items.map((item) => (
          <ProductCard key={item.id} product={item} />
        ))}
      </div>
    </section>
  );
}
