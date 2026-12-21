import { useMemo } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { ProductCard } from "@/ui/components/visuals";
import { useShop } from "@/application/shop/shop-context";
import { useTitle } from "@/ui/hooks/use-title";
import { useFavorites } from "@/ui/hooks/use-lists";
import { t } from "@/ui/i18n/i18n";
import { piecesLabel, sortLabel } from "@/ui/i18n/store-labels";
import {
  isSortKey,
  queryFromParams,
  searchProducts,
  sortLabels,
  withParam,
  type SortKey,
} from "@/domain/catalog/search";

const SORT_KEYS = Object.keys(sortLabels).filter(isSortKey) as SortKey[];

/** Todo el estado del catálogo vive en la URL: se puede compartir y funciona con atrás/adelante. */
export function CatalogPage() {
  useTitle(t("catalog.title"));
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
      <p className="eyebrow">{t("catalog.title")}</p>
      <h1>{t("catalog.heading")}</h1>
      <search className="toolbar">
        <input
          type="search"
          value={query.q}
          onChange={(event) => setParam("q", event.target.value)}
          placeholder={t("catalog.search")}
          aria-label={t("catalog.search")}
        />
        <input
          type="number"
          value={params.get("precio_min") ?? ""}
          onChange={(event) => setParam("precio_min", event.target.value)}
          placeholder={t("catalog.priceMinPlaceholder")}
          aria-label={t("catalog.priceMin")}
          min="0"
          step="any"
        />
        <input
          type="number"
          value={params.get("precio_max") ?? ""}
          onChange={(event) => setParam("precio_max", event.target.value)}
          placeholder={t("catalog.priceMaxPlaceholder")}
          aria-label={t("catalog.priceMax")}
          min="0"
          step="any"
        />
        <select
          value={query.sort}
          onChange={(event) => isSortKey(event.target.value) && setParam("orden", event.target.value)}
          aria-label={t("catalog.sortBy")}
        >
          {SORT_KEYS.map((key) => (
            <option key={key} value={key}>
              {sortLabel(key)}
            </option>
          ))}
        </select>
        <Link className="btn" to="/favoritos">
          {favorites.ids.length > 0 ? t("catalog.favoritesCount", { count: favorites.ids.length }) : t("catalog.favorites")}
        </Link>
      </search>
      <fieldset className="chips">
        <legend className="sr-only">{t("catalog.categories")}</legend>
        <button type="button" className={!query.category ? "on" : ""} aria-pressed={!query.category} onClick={() => setParam("categoria", "")}>
          {t("catalog.all")}
        </button>
        {categories.map((item) => (
          <button
            key={item}
            type="button"
            className={query.category === item ? "on" : ""}
            aria-pressed={query.category === item}
            onClick={() => setParam("categoria", item)}
          >
            {item}
          </button>
        ))}
      </fieldset>
      {!ready ? <p className="muted">{t("common.loadingShop")}</p> : null}
      {/* Región en vivo: anuncia cuántas piezas quedan tras filtrar. */}
      <p className="muted" role="status" aria-live="polite">
        {ready ? piecesLabel(result.total) : ""}
        {ready && result.approximate ? " · resultados parecidos a lo que has escrito" : ""}
      </p>
      {ready && result.total === 0 ? (
        <div className="empty-state">
          <p className="empty">{t("catalog.none")}</p>
          {filtering ? (
            <button className="btn solid" type="button" onClick={() => setParams(new URLSearchParams(), { replace: true })}>
              {t("catalog.clear")}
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
        <nav className="pager" aria-label={t("catalog.pages")}>
          <button
            className="btn"
            type="button"
            disabled={result.page <= 1}
            onClick={() => setParam("pagina", result.page - 1 === 1 ? "" : String(result.page - 1))}
          >
            {t("catalog.prev")}
          </button>
          <span>{t("catalog.pageOf", { page: result.page, pages: result.pages })}</span>
          <button
            className="btn"
            type="button"
            disabled={result.page >= result.pages}
            onClick={() => setParam("pagina", String(result.page + 1))}
          >
            {t("catalog.next")}
          </button>
        </nav>
      ) : null}
    </div>
  );
}
