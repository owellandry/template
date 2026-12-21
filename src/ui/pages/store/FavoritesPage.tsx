import { Link } from "react-router-dom";
import { ProductCard } from "@/ui/components/visuals";
import { useShop } from "@/application/shop/shop-context";
import { useFavorites } from "@/ui/hooks/use-lists";
import { useTitle } from "@/ui/hooks/use-title";
import { t } from "@/ui/i18n/i18n";

export function FavoritesPage() {
  useTitle(t("favorites.title"));
  const { ready, products } = useShop();
  const favorites = useFavorites();
  const saved = favorites.ids
    .map((id) => products.find((product) => product.id === id && product.active))
    .filter((product) => product !== undefined);

  return (
    <div className="wrap page">
      <p className="eyebrow">{t("favorites.title")}</p>
      <h1>{t("favorites.heading")}</h1>
      <p className="muted">{t("favorites.note")}</p>
      {ready && saved.length === 0 ? (
        <div className="empty-state">
          <p className="empty">{t("favorites.empty")}</p>
          <Link className="btn solid" to="/catalogo">
            {t("common.lookCatalog")}
          </Link>
        </div>
      ) : null}
      <div className="product-grid">
        {saved.map((product) => (
          <ProductCard key={product.id} product={product} />
        ))}
      </div>
    </div>
  );
}
