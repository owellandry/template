import { Link } from "react-router-dom";
import { ProductCard } from "@/ui/components/visuals";
import { useShop } from "@/application/shop/shop-context";
import { useFavorites } from "@/ui/hooks/use-lists";
import { useTitle } from "@/ui/hooks/use-title";

export function FavoritesPage() {
  useTitle("Favoritos");
  const { ready, products } = useShop();
  const favorites = useFavorites();
  const saved = favorites.ids
    .map((id) => products.find((product) => product.id === id && product.active))
    .filter((product) => product !== undefined);

  return (
    <div className="wrap page">
      <p className="eyebrow">Favoritos</p>
      <h1>Lo que te ha gustado</h1>
      <p className="muted">Se guardan solo en este navegador.</p>
      {ready && saved.length === 0 ? (
        <div className="empty-state">
          <p className="empty">Todavía no has guardado ninguna pieza.</p>
          <Link className="btn solid" to="/catalogo">
            Mirar el catálogo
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
