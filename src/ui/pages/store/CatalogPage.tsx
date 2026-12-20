import { useMemo } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { ProductCard } from "@/ui/components/visuals";
import { useShop } from "@/application/shop/shop-context";
import { useTitle } from "@/ui/hooks/use-title";
import { euros } from "@/domain/shared/money";

export function CatalogPage() {
  useTitle("Catálogo");
  const { ready, products } = useShop();
  const [params, setParams] = useSearchParams();
  const category = params.get("categoria") ?? "";
  const query = params.get("q") ?? "";
  const maxPrice = params.get("precio_max") ?? "";

  const visible = products.filter((product) => product.active);
  const categories = useMemo(
    () => [...new Set(visible.map((product) => product.category))].sort((a, b) => a.localeCompare(b, "es")),
    [visible],
  );

  const shown = visible.filter((product) => {
    const matchesCategory = !category || product.category === category;
    const haystack = `${product.name} ${product.category} ${product.description}`.toLowerCase();
    const matchesQuery = haystack.includes(query.trim().toLowerCase());
    const matchesPrice = !maxPrice || product.priceCents <= Number(maxPrice) * 100;
    return matchesCategory && matchesQuery && matchesPrice;
  });

  function setParam(key: string, value: string) {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    setParams(next, { replace: true });
  }

  return (
    <div className="wrap page">
      <p className="eyebrow">Catálogo</p>
      <h1>Piezas a la venta</h1>
      <div className="toolbar">
        <input
          value={query}
          onChange={(event) => setParam("q", event.target.value)}
          placeholder="Buscar una pieza"
          aria-label="Buscar una pieza"
        />
        <input
          type="number"
          value={maxPrice}
          onChange={(event) => setParam("precio_max", event.target.value)}
          placeholder="Precio máx. (€)"
          aria-label="Precio máximo"
          min="0"
          step="any"
        />
      </div>
      <div className="chips">
        <button type="button" className={!category ? "on" : ""} onClick={() => setParam("categoria", "")}>
          Todas
        </button>
        {categories.map((item) => (
          <button
            key={item}
            type="button"
            className={category === item ? "on" : ""}
            onClick={() => setParam("categoria", item)}
          >
            {item}
          </button>
        ))}
      </div>
      {!ready ? <p className="muted">Cargando la tienda…</p> : null}
      {ready && shown.length === 0 ? (
        <div className="empty-state">
          <p className="empty">Ninguna pieza coincide con tus filtros.</p>
          <Link className="btn solid" to="/catalogo" onClick={() => setParam("q", "")} onClickCapture={() => {}}>
            Limpiar filtros
          </Link>
        </div>
      ) : null}
      <div className="product-grid">
        {shown.map((product) => (
          <ProductCard key={product.id} product={product} />
        ))}
      </div>
      {ready && shown.length > 0 && maxPrice && (
        <p className="muted" style={{ marginTop: "1rem", fontSize: "0.92rem" }}>
          Mostrando piezas hasta {euros(Number(maxPrice) * 100)}
        </p>
      )}
    </div>
  );
}
