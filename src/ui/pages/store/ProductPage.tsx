import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ProductVisual } from "@/ui/components/visuals";
import { useShop } from "@/application/shop/shop-context";
import { euros } from "@/domain/shared/money";
import { leadText } from "@/domain/shared/text";
import { useTitle } from "@/ui/hooks/use-title";

const stockConfig: Record<string, { label: string; color: string }> = {
  disponible: { label: "En el taller", color: "var(--success)" },
  bajo: { label: "Quedan pocas", color: "var(--warning)" },
  agotado: { label: "Agotado en el taller", color: "var(--danger)" },
};

export function ProductPage() {
  const { slug } = useParams();
  const { ready, products, addToCart, cart } = useShop();
  const product = products.find((entry) => entry.slug === slug);
  const [qty, setQty] = useState(1);
  const [added, setAdded] = useState(false);
  const inCart = cart.some((line) => line.productId === product?.id);
  useTitle(product?.name ?? "Pieza");

  if (!ready) {
    return (
      <div className="wrap page">
        <p className="muted">Cargando la pieza…</p>
      </div>
    );
  }
  if (!product || (!product.active && !cart.some((line) => line.productId === product.id))) {
    return (
      <div className="wrap page">
        <h1>Esa pieza no está.</h1>
        <Link to="/catalogo">Volver al catálogo</Link>
      </div>
    );
  }

  const soldOut = product.supplierStock === "agotado";
  const stock = stockConfig[product.supplierStock] ?? stockConfig.disponible;

  return (
    <div className="wrap page">
      <p className="eyebrow">
        <Link to="/catalogo">{product.category}</Link>
      </p>
      <div className="product-layout">
        <ProductVisual product={product} alt={product.name} />
        <div className="buy-box">
          {!product.active ? (
            <p className="banner">Oculta en la tienda. Solo la ves porque tienes algo en la cesta.</p>
          ) : null}
          <h1>{product.name}</h1>
          <p className="lede">{product.description}</p>
          <p className="price">{euros(product.priceCents)}</p>
          <p className="muted">
            {leadText(product.leadDays)}.
            <span style={{ color: stock.color, fontWeight: 600 }}>{stock.label}</span>. Envío gratis desde 50 €.
          </p>
          <div className="qty">
            <button
              type="button"
              onClick={() => setQty((value) => Math.max(1, value - 1))}
              aria-label="Menos"
              disabled={soldOut || inCart}
            >
              −
            </button>
            <span>{qty}</span>
            <button
              type="button"
              onClick={() => setQty((value) => Math.min(20, value + 1))}
              aria-label="Más"
              disabled={soldOut || inCart}
            >
              +
            </button>
          </div>
          <button
            className="btn solid"
            type="button"
            disabled={soldOut || inCart}
            onClick={() => {
              addToCart(product.id, qty);
              setAdded(true);
            }}
          >
            {inCart ? "Ya está en la cesta" : soldOut ? "Agotado en el taller" : "Añadir a la cesta"}
          </button>
          {added && !soldOut && !inCart ? (
            <p style={{ color: "var(--success)", fontWeight: 600, marginTop: "0.8rem" }}>
              Añadido a la cesta.{" "}
              <Link to="/cesta" style={{ textDecoration: "underline", color: "var(--success)" }}>
                Ver la cesta
              </Link>
            </p>
          ) : null}
        </div>
      </div>
    </div>
  );
}
