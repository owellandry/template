import { useMemo } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { ProductCard } from "@/ui/components/visuals";
import { useShop } from "@/application/shop/shop-context";
import { useTitle } from "@/ui/hooks/use-title";
import { useFavorites } from "@/ui/hooks/use-lists";
import {
  isSortKey,
  queryFromParams,
  searchProducts,
  sortLabels,
  withParam,
} from "@/domain/catalog/search";

/** Todo el estado del catálogo vive en la URL: se puede compartir y funciona con atrás/adelante. */
export function CatalogPage() {
  useTitle("Catálogo");
  const { ready, products } = useShop();
  const favorites = useFavorites();
  const [params, setParams] = useSearchParams();
  const query = queryFromParams(params);

  const visible = useMemo(() => products.filter((product) => product.active), [products]);
  const categories = useMemo(
    () => [...new Set(visible.map((product) => product.category))].sort((a, b) => a.localeCompare(b, "es")),
    [visible],
  );
  const result = useMemo(() => searchProducts(visible, query), [visible, query]);
  const filtering = !!(query.q || query.category || params.get("precio_min") || params.get("precio_max"));

  function setParam(key: string, value: string) {
    setParams(withParam(params, key, value), { replace: key !== "pagina" });
  }

  return (
    <div className="wrap page">
      <p className="eyebrow">Catálogo</p>
      <h1>Piezas a la venta</h1>
      <search className="toolbar">
        <input
          type="search"
          value={query.q}
          onChange={(event) => setParam("q", event.target.value)}
          placeholder="Buscar una pieza"
          aria-label="Buscar una pieza"
        />
        <input
          type="number"
          value={params.get("precio_min") ?? ""}
          onChange={(event) => setParam("precio_min", event.target.value)}
          placeholder="Desde (€)"
          aria-label="Precio mínimo"
          min="0"
          step="any"
        />
        <input
          type="number"
          value={params.get("precio_max") ?? ""}
          onChange={(event) => setParam("precio_max", event.target.value)}
          placeholder="Hasta (€)"
          aria-label="Precio máximo"
          min="0"
          step="any"
        />
        <select
          value={query.sort}
          onChange={(event) => isSortKey(event.target.value) && setParam("orden", event.target.value)}
          aria-label="Ordenar por"
        >
          {Object.entries(sortLabels).map(([key, label]) => (
            <option key={key} value={key}>
              {label}
            </option>
          ))}
        </select>
        <Link className="btn" to="/favoritos">
          Favoritos{favorites.ids.length > 0 ? ` (${favorites.ids.length})` : ""}
        </Link>
      </search>
      <div className="chips">
        <button type="button" className={!query.category ? "on" : ""} onClick={() => setParam("categoria", "")}>
          Todas
        </button>
        {categories.map((item) => (
          <button
            key={item}
            type="button"
            className={query.category === item ? "on" : ""}
            onClick={() => setParam("categoria", item)}
          >
            {item}
          </button>
        ))}
      </div>
      {!ready ? <p className="muted">Cargando la tienda…</p> : null}
      {ready ? (
        <p className="muted" aria-live="polite">
          {result.total === 1 ? "1 pieza" : `${result.total} piezas`}
          {result.approximate ? " · resultados parecidos a lo que has escrito" : ""}
        </p>
      ) : null}
      {ready && result.total === 0 ? (
        <div className="empty-state">
          <p className="empty">Ninguna pieza coincide con tus filtros.</p>
          {filtering ? (
            <button className="btn solid" type="button" onClick={() => setParams(new URLSearchParams(), { replace: true })}>
              Limpiar filtros
            </button>
          ) : null}
        </div>
      ) : null}
      <div className="product-grid">
        {result.items.map((product) => (
          <ProductCard key={product.id} product={product} />
        ))}
      </div>
      {result.pages > 1 ? (
        <nav className="pager" aria-label="Páginas del catálogo">
          <button
            className="btn"
            type="button"
            disabled={result.page <= 1}
            onClick={() => setParam("pagina", result.page - 1 === 1 ? "" : String(result.page - 1))}
          >
            Anterior
          </button>
          <span>
            Página {result.page} de {result.pages}
          </span>
          <button
            className="btn"
            type="button"
            disabled={result.page >= result.pages}
            onClick={() => setParam("pagina", String(result.page + 1))}
          >
            Siguiente
          </button>
        </nav>
      ) : null}
    </div>
  );
}
