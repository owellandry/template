import { useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { BoughtTogether } from "@/ui/components/BoughtTogether";
import { FavoriteButton, ProductCard, ProductGallery } from "@/ui/components/visuals";
import { useShop } from "@/application/shop/shop-context";
import { relatedProducts } from "@/domain/catalog/search";
import { euros } from "@/domain/shared/money";
import { leadText } from "@/domain/shared/text";
import { useProductSeo } from "@/ui/seo/use-product-seo";
import {
  findVariant,
  isLowStock,
  isSoldOut,
  maxQty,
  priceRange,
  unitStock,
  variantLabel,
} from "@/domain/product/stock";
import { rememberViewed, useRecentlyViewed } from "@/ui/hooks/use-lists";

export function ProductPage() {
  const { slug } = useParams();
  const { ready, products, addToCart, cart, settings } = useShop();
  const product = products.find((entry) => entry.slug === slug);
  const [qty, setQty] = useState(1);
  const [variantId, setVariantId] = useState<string | null>(null);
  const [added, setAdded] = useState(false);
  useProductSeo(product);
  const recent = useRecentlyViewed();

  const productId = product?.id;
  useEffect(() => {
    if (productId) rememberViewed(productId);
    setQty(1);
    setVariantId(null);
    setAdded(false);
  }, [productId]);

  const related = useMemo(() => (product ? relatedProducts(product, products) : []), [product, products]);
  const viewed = useMemo(
    () =>
      recent
        .filter((id) => id !== productId)
        .map((id) => products.find((entry) => entry.id === id && entry.active))
        .filter((entry) => entry !== undefined)
        .slice(0, 4),
    [recent, products, productId],
  );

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

  const hasVariants = product.variants.length > 0;
  const variant = findVariant(product, variantId);
  const soldOut = isSoldOut(product);
  const range = priceRange(product);
  const price = variant ? variant.priceCents : range.min;
  const available = unitStock(product, variant);
  const optionSoldOut = variant ? available !== null && available <= 0 : false;
  const needsChoice = hasVariants && !variant;
  const inCart = cart.some((line) => line.productId === product.id && (line.variantId ?? null) === (variant?.id ?? null));
  const limit = maxQty(product, variant);
  const freeFrom = settings.shipping.zones.peninsula.freeFromCents;

  let stockText = "En el taller";
  let stockColor = "var(--success)";
  if (soldOut || optionSoldOut) {
    stockText = "Agotado";
    stockColor = "var(--danger)";
  } else if (available !== null && available <= 3) {
    stockText = available === 1 ? "Queda 1" : `Quedan ${available}`;
    stockColor = "var(--warning)";
  } else if (!variant && isLowStock(product)) {
    stockText = "Quedan pocas";
    stockColor = "var(--warning)";
  }

  const blocked = soldOut || optionSoldOut || needsChoice || inCart;
  let buttonText = "Añadir a la cesta";
  if (soldOut || optionSoldOut) buttonText = "Agotado";
  else if (needsChoice) buttonText = "Elige una opción";
  else if (inCart) buttonText = "Ya está en la cesta";

  return (
    <div className="wrap page">
      <p className="eyebrow">
        <Link to="/catalogo">{product.category}</Link>
      </p>
      <div className="product-layout">
        <ProductGallery key={product.id} product={product} />
        <div className="buy-box">
          {!product.active ? (
            <p className="banner">Oculta en la tienda. Solo la ves porque tienes algo en la cesta.</p>
          ) : null}
          <h1>{product.name}</h1>
          <p className="lede">{product.description}</p>
          <p className="price">
            {!variant && range.min !== range.max ? "Desde " : ""}
            {euros(price)}
          </p>
          {hasVariants ? (
            <fieldset className="options">
              <legend>Elige una opción</legend>
              {product.variants.map((option) => {
                const out = option.stock !== null && option.stock <= 0;
                return (
                  <button
                    key={option.id}
                    type="button"
                    className={option.id === variant?.id ? "on" : ""}
                    aria-pressed={option.id === variant?.id}
                    disabled={out}
                    onClick={() => {
                      setVariantId(option.id);
                      setQty(1);
                      setAdded(false);
                    }}
                  >
                    {variantLabel(option)}
                    {range.min !== range.max ? ` · ${euros(option.priceCents)}` : ""}
                  </button>
                );
              })}
            </fieldset>
          ) : null}
          <p className="muted">
            {leadText(product.leadDays)}.{" "}
            <span style={{ color: stockColor, fontWeight: 600 }}>{stockText}</span>.
            {freeFrom !== null && freeFrom > 0 ? ` Envío gratis desde ${euros(freeFrom)}.` : ""}
          </p>
          <div className="qty">
            <button
              type="button"
              onClick={() => setQty((value) => Math.max(1, value - 1))}
              aria-label="Menos"
              disabled={blocked}
            >
              −
            </button>
            <span>{qty}</span>
            <button
              type="button"
              onClick={() => setQty((value) => Math.min(Math.max(1, limit), value + 1))}
              aria-label="Más"
              disabled={blocked || qty >= limit}
            >
              +
            </button>
          </div>
          <div className="hero-actions">
            <button
              className="btn solid"
              type="button"
              disabled={blocked}
              onClick={() => {
                addToCart(product.id, qty, variant?.id ?? null);
                setAdded(true);
              }}
            >
              {buttonText}
            </button>
            <FavoriteButton product={product} />
          </div>
          {added && inCart ? (
            <p style={{ color: "var(--success)", fontWeight: 600, marginTop: "0.8rem" }}>
              Añadido a la cesta.{" "}
              <Link to="/cesta" style={{ textDecoration: "underline", color: "var(--success)" }}>
                Ver la cesta
              </Link>
            </p>
          ) : null}
        </div>
      </div>
      {related.length > 0 ? (
        <section aria-labelledby="relacionados">
          <h2 id="relacionados">Te puede gustar</h2>
          <div className="mini-row">
            {related.map((item) => (
              <ProductCard key={item.id} product={item} />
            ))}
          </div>
        </section>
      ) : null}
      <BoughtTogether product={product} products={products} />
      {viewed.length > 0 ? (
        <section aria-labelledby="vistos">
          <h2 id="vistos">Vistos hace poco</h2>
          <div className="mini-row">
            {viewed.map((item) => (
              <ProductCard key={item.id} product={item} />
            ))}
          </div>
        </section>
      ) : null}
    </div>
  );
}
