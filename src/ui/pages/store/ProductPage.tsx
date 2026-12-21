import { useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { BoughtTogether } from "@/ui/components/BoughtTogether";
import { FavoriteButton, ProductCard, ProductGallery } from "@/ui/components/visuals";
import { useShop } from "@/application/shop/shop-context";
import { relatedProducts } from "@/domain/catalog/search";
import { euros } from "@/domain/shared/money";
import { t } from "@/ui/i18n/i18n";
import { leadLabel } from "@/ui/i18n/store-labels";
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
        <p className="muted" role="status">{t("product.loading")}</p>
      </div>
    );
  }
  if (!product || (!product.active && !cart.some((line) => line.productId === product.id))) {
    return (
      <div className="wrap page">
        <h1>{t("product.missing")}</h1>
        <Link to="/catalogo">{t("common.backToCatalog")}</Link>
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

  let stockText = t("product.stock.workshop");
  let stockColor = "var(--success)";
  if (soldOut || optionSoldOut) {
    stockText = t("product.soldOut");
    stockColor = "var(--danger)";
  } else if (available !== null && available <= 3) {
    stockText = available === 1 ? t("product.stock.left.one") : t("product.stock.left.other", { count: available });
    stockColor = "var(--warning)";
  } else if (!variant && isLowStock(product)) {
    stockText = t("product.stock.few");
    stockColor = "var(--warning)";
  }

  const blocked = soldOut || optionSoldOut || needsChoice || inCart;
  let buttonText = t("product.add");
  if (soldOut || optionSoldOut) buttonText = t("product.soldOut");
  else if (needsChoice) buttonText = t("product.chooseOption");
  else if (inCart) buttonText = t("product.inCart");

  return (
    <div className="wrap page">
      <p className="eyebrow">
        <Link to="/catalogo">{product.category}</Link>
      </p>
      <div className="product-layout">
        <ProductGallery key={product.id} product={product} />
        <div className="buy-box">
          {!product.active ? (
            <p className="banner" role="note">
              {t("product.hidden")}
            </p>
          ) : null}
          <h1>{product.name}</h1>
          <p className="lede">{product.description}</p>
          <p className="price">
            {!variant && range.min !== range.max ? t("product.from") : ""}
            {euros(price)}
          </p>
          {hasVariants ? (
            <fieldset className="options">
              <legend>{t("product.chooseOption")}</legend>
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
            {leadLabel(product.leadDays)}.{" "}
            <span style={{ color: stockColor, fontWeight: 600 }}>{stockText}</span>.
            {freeFrom !== null && freeFrom > 0 ? ` ${t("product.freeFrom", { amount: euros(freeFrom) })}` : ""}
          </p>
          <div className="qty">
            <button
              type="button"
              onClick={() => setQty((value) => Math.max(1, value - 1))}
              aria-label={t("product.qty.less")}
              disabled={blocked}
            >
              −
            </button>
            <span aria-live="polite">
              <span className="sr-only">{t("product.qty.value", { qty })}</span>
              <span aria-hidden="true">{qty}</span>
            </span>
            <button
              type="button"
              onClick={() => setQty((value) => Math.min(Math.max(1, limit), value + 1))}
              aria-label={t("product.qty.more")}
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
          {/* La región en vivo existe siempre: así el lector de pantalla anuncia el aviso cuando aparece. */}
          <div role="status">
            {added && inCart ? (
              <p style={{ color: "var(--success)", fontWeight: 600, marginTop: "0.8rem" }}>
                {t("product.added")}{" "}
                <Link to="/cesta" style={{ textDecoration: "underline", color: "var(--success)" }}>
                  {t("product.seeCart")}
                </Link>
              </p>
            ) : null}
          </div>
        </div>
      </div>
      {related.length > 0 ? (
        <section aria-labelledby="relacionados">
          <h2 id="relacionados">{t("product.related")}</h2>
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
          <h2 id="vistos">{t("product.viewed")}</h2>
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
