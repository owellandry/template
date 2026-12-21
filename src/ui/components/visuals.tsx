import { t } from "@/ui/i18n/i18n";
import { leadLabel, statusLabel } from "@/ui/i18n/store-labels";
import { euros } from "@/domain/shared/money";
import { safeImage } from "@/domain/shared/text";
import { useShop } from "@/application/shop/shop-context";
import type { OrderStatus } from "@/domain/order/order";
import type { Motif, Product } from "@/domain/product/product";
import { isLowStock, isSoldOut, priceRange } from "@/domain/product/stock";
import { useFavorites } from "@/ui/hooks/use-lists";
import { Link } from "react-router-dom";
import { useState } from "react";

const stockConfig: Record<string, { label: string; color: string }> = {
  disponible: { label: "En el taller", color: "var(--success)" },
  bajo: { label: "Quedan pocas", color: "var(--warning)" },
  agotado: { label: "Agotado", color: "var(--danger)" },
};

const strokes: Record<Motif, string> = {
  lamp: "M40 62h24M52 62V38m-14 0h28l-4-16H42L38 38z",
  cup: "M28 28h36v20a14 14 0 0 1-14 14H42A14 14 0 0 1 28 48V28zm36 6h8a8 8 0 0 1 0 16h-8",
  notebook: "M30 22h44v52H30zM40 22v52M48 36h16M48 46h16",
  soap: "M28 40c0-8 10-14 24-14s24 6 24 14v16c0 8-10 14-24 14s-24-6-24-14V40z",
  bag: "M36 36h32l6 36H30l6-36zm8 0v-6a8 8 0 0 1 16 0v6",
  candle: "M40 78h24V42H40v36zm12-36V24m-6 8c4-6 8-6 12 0",
  earring: "M40 24h4l2 10a10 10 0 1 0 12 0l2-10h4M34 70a8 8 0 1 0 16 0M54 70a8 8 0 1 0 16 0",
  blanket: "M24 30h56v40H24zM24 42h56M24 54h56M40 30v40M56 30v40",
};

export function MotifMark({ name }: { name: string }) {
  const d = strokes[name as Motif] ?? strokes.lamp;
  return (
    <svg viewBox="0 0 104 104" aria-hidden="true">
      <path d={d} fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  );
}

export function ProductVisual({ product, alt, src }: { product: Product; alt?: string; src?: string }) {
  const image = safeImage(src ?? product.imageUrl);
  return (
    <div className="visual" style={{ background: product.swatch }}>
      {image ? <img src={image} alt={alt ?? ""} /> : <MotifMark name={product.motif} />}
    </div>
  );
}

/** Foto grande con miniaturas para cambiar de foto. Sin fotos, el dibujo de la pieza. */
export function ProductGallery({ product }: { product: Product }) {
  const photos = product.images.length > 0 ? product.images : product.imageUrl ? [product.imageUrl] : [];
  const [index, setIndex] = useState(0);
  const current = photos[Math.min(index, Math.max(0, photos.length - 1))];
  return (
    <div className="gallery">
      <ProductVisual product={product} alt={product.name} src={current} />
      {photos.length > 1 ? (
        <ul className="gallery-thumbs" aria-label={t("gallery.label")}>
          {photos.map((photo, position) => (
            <li key={photo}>
              <button
                type="button"
                className={position === index ? "on" : ""}
                onClick={() => setIndex(position)}
                aria-label={t("gallery.photo", { n: position + 1, total: photos.length })}
                aria-current={position === index}
              >
                <img src={safeImage(photo) ?? ""} alt="" />
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

export function FavoriteButton({ product }: { product: Product }) {
  const favorites = useFavorites();
  const on = favorites.has(product.id);
  return (
    <button
      type="button"
      className={`fav ${on ? "on" : ""}`}
      aria-pressed={on}
      aria-label={on ? t("fav.remove", { name: product.name }) : t("fav.add", { name: product.name })}
      onClick={() => favorites.toggle(product.id)}
    >
      <svg viewBox="0 0 24 24" aria-hidden="true" width="20" height="20">
        <path
          d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z"
          fill={on ? "currentColor" : "none"}
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinejoin="round"
        />
      </svg>
    </button>
  );
}

export function StatusPill({ status }: { status: OrderStatus }) {
  return <span className={`pill ${status}`}>{statusLabel(status)}</span>;
}

export function ProductCard({ product }: { product: Product }) {
  const { addToCart, cart } = useShop();
  const soldOut = !product.active || isSoldOut(product);
  const hasVariants = product.variants.length > 0;
  const inCart = cart.some((line) => line.productId === product.id);
  const stock = stockConfig[product.supplierStock] ?? stockConfig.disponible;
  const range = priceRange(product);
  const low = isLowStock(product);

  return (
    <article className="product-card">
      <div className="card-fav">
        <FavoriteButton product={product} />
      </div>
      <Link to={`/producto/${product.slug}`}>
        <ProductVisual product={product} alt={product.name} />
        <h3>{product.name}</h3>
      </Link>
      <p className="muted" style={{ fontSize: "0.88rem" }}>
        {leadLabel(product.leadDays)} · {product.category}
      </p>
      {low && (
        <p style={{ color: stock.color, fontSize: "0.82rem", fontWeight: 600, margin: "4px 0 8px" }}>
          {t("card.lowStock")}
        </p>
      )}
      <div className="price-row">
        <strong>
          {range.min !== range.max ? t("card.fromPrice") : ""}
          {euros(range.min)}
        </strong>
        {hasVariants && !soldOut ? (
          <Link className="btn tiny" to={`/producto/${product.slug}`}>
            {t("card.choose")}
          </Link>
        ) : (
          <button
            className="btn tiny"
            type="button"
            disabled={soldOut || inCart}
            aria-label={inCart || soldOut ? undefined : t("card.addNamed", { name: product.name })}
            onClick={() => !soldOut && addToCart(product.id)}
          >
            {inCart ? t("card.inCart") : soldOut ? t("card.soldOut") : t("card.add")}
          </button>
        )}
      </div>
    </article>
  );
}
