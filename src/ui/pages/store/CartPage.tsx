import { useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { lineProblems, lineKeyOf, quote } from "@/domain/pricing/pricing";
import { ProductVisual } from "@/ui/components/visuals";
import { useShop } from "@/application/shop/shop-context";
import { couponSummary } from "@/domain/coupon/coupon";
import { euros } from "@/domain/shared/money";
import { findVariant, maxQty, variantLabel } from "@/domain/product/stock";
import { useTitle } from "@/ui/hooks/use-title";
import { t } from "@/ui/i18n/i18n";

export function CartPage() {
  useTitle(t("cart.title"));
  const { products, cart, setQty, clearCart, coupon, applyCoupon, removeCoupon, settings } = useShop();
  const [code, setCode] = useState("");
  const [couponError, setCouponError] = useState("");
  const [checking, setChecking] = useState(false);

  const lines = cart
    .map((line) => {
      const product = products.find((entry) => entry.id === line.productId && entry.active);
      return product ? { ...line, product, variant: findVariant(product, line.variantId) } : null;
    })
    .filter((line) => line !== null);

  const problems = lineProblems(
    products,
    lines.map((line) => ({ productId: line.product.id, variantId: line.variantId, qty: line.qty })),
  );

  let priced: ReturnType<typeof quote> | null = null;
  let problem = "";
  if (lines.length > 0) {
    const items = lines.map((line) => ({ productId: line.product.id, variantId: line.variantId, qty: line.qty }));
    try {
      priced = quote(products, items, undefined, { shipping: settings.shipping, coupon });
    } catch (error) {
      problem = error instanceof Error ? error.message : t("cart.calcError");
      // Sin stock en alguna línea: se enseña el desglose igualmente, el aviso va en cada línea.
      try {
        priced = quote(products, items, undefined, { shipping: settings.shipping, checkStock: false });
      } catch {
        priced = null;
      }
    }
  }
  const subtotalCents = priced?.subtotalCents ?? 0;

  async function onCoupon(event: FormEvent) {
    event.preventDefault();
    if (!code.trim()) return;
    setChecking(true);
    setCouponError("");
    try {
      await applyCoupon(code, subtotalCents);
      setCode("");
    } catch (caught) {
      setCouponError(caught instanceof Error ? caught.message : t("cart.couponError"));
    } finally {
      setChecking(false);
    }
  }

  return (
    <div className="wrap page narrow">
      <div className="section-head">
        <div>
          <p className="eyebrow">{t("cart.title")}</p>
          <h1>{t("cart.heading")}</h1>
        </div>
        {lines.length > 0 && (
          <button className="btn" type="button" onClick={() => clearCart()}>
            {t("cart.clear")}
          </button>
        )}
      </div>
      {lines.length === 0 ? (
        <div className="empty-state">
          <p className="empty">{t("cart.empty")}</p>
          <Link className="btn solid" to="/catalogo">
            {t("common.lookCatalog")}
          </Link>
        </div>
      ) : (
        <>
          <ul className="cart-list" aria-label={t("cart.lines")}>
            {lines.map((line) => {
              const key = lineKeyOf({ productId: line.product.id, variantId: line.variantId });
              const lineProblem = problems.get(key);
              const unit = line.variant ? line.variant.priceCents : line.product.priceCents;
              const limit = maxQty(line.product, line.variant);
              const name = line.variant ? `${line.product.name} (${variantLabel(line.variant)})` : line.product.name;
              return (
                <li key={key}>
                  <div style={{ display: "flex", gap: 12, alignItems: "center" }}>
                    <ProductVisual product={line.product} alt={line.product.name} />
                    <div>
                      <strong>{line.product.name}</strong>
                      {line.variant ? (
                        <p className="muted" style={{ margin: 0, fontSize: "0.88rem" }}>
                          {variantLabel(line.variant)}
                        </p>
                      ) : null}
                      <p className="muted" style={{ margin: 0, fontSize: "0.88rem" }}>
                        {euros(unit)}
                      </p>
                      {lineProblem ? (
                        <p className="line-problem" role="alert">
                          {lineProblem}
                          {line.qty > limit && limit > 0 ? (
                            <>
                              {" "}
                              <button
                                className="btn tiny"
                                type="button"
                                onClick={() => setQty(line.product.id, limit, line.variantId)}
                              >
                                {t("cart.keep", { limit })}
                              </button>
                            </>
                          ) : null}
                        </p>
                      ) : null}
                    </div>
                  </div>
                  <div className="qty">
                    <button
                      type="button"
                      onClick={() => setQty(line.product.id, line.qty - 1, line.variantId)}
                      aria-label={t("cart.qty.less", { name })}
                    >
                      −
                    </button>
                    <span aria-live="polite">
                      <span className="sr-only">{t("cart.qty.value", { qty: line.qty, name })}</span>
                      <span aria-hidden="true">{line.qty}</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => setQty(line.product.id, line.qty + 1, line.variantId)}
                      aria-label={t("cart.qty.more", { name })}
                      disabled={line.qty >= limit}
                    >
                      +
                    </button>
                  </div>
                  <b>{euros(unit * line.qty)}</b>
                </li>
              );
            })}
          </ul>
          {problem && problems.size === 0 ? (
            <p className="form-error" role="alert">
              {problem}
            </p>
          ) : null}
          {problems.size > 0 ? (
            <p className="form-error" role="alert">
              {t("cart.review")}
            </p>
          ) : null}
          <form className="coupon-box" onSubmit={(event) => void onCoupon(event)}>
            {coupon ? (
              <p className="coupon-ok">
                {t("cart.couponApplied", { code: coupon.code, summary: couponSummary(coupon) })}{" "}
                <button className="btn tiny" type="button" onClick={() => removeCoupon()}>
                  {t("cart.couponRemove")}
                </button>
              </p>
            ) : (
              <>
                <input
                  value={code}
                  onChange={(event) => setCode(event.target.value)}
                  placeholder={t("cart.couponPlaceholder")}
                  aria-label={t("cart.couponLabel")}
                  autoCapitalize="characters"
                  autoComplete="off"
                />
                <button className="btn" type="submit" disabled={checking || !code.trim()}>
                  {checking ? t("cart.couponChecking") : t("cart.couponApply")}
                </button>
              </>
            )}
          </form>
          {couponError ? (
            <p className="form-error" role="alert">
              {couponError}
            </p>
          ) : null}
          {priced ? (
            <div className="summary">
              <p>
                <span>{t("cart.pieces")}</span>
                <span>{euros(priced.subtotalCents)}</span>
              </p>
              {priced.discountCents > 0 ? (
                <p>
                  <span>{t("cart.discount", { code: priced.coupon?.code ?? "" })}</span>
                  <span>−{euros(priced.discountCents)}</span>
                </p>
              ) : null}
              <p>
                <span>{t("cart.shippingPeninsula")}</span>
                <span>{priced.shippingCents === 0 ? t("common.free") : euros(priced.shippingCents)}</span>
              </p>
              <p className="total">
                <span>{t("common.total")}</span>
                <span>{euros(priced.totalCents)}</span>
              </p>
              <p className="muted" style={{ fontSize: "0.85rem" }}>
                {t("cart.shippingNote")}
              </p>
              <Link
                className={`btn solid ${problem ? "disabled" : ""} w-full`}
                to={problem ? "/cesta" : "/pago"}
                aria-disabled={problem ? true : undefined}
              >
                {t("cart.continue")}
              </Link>
            </div>
          ) : null}
        </>
      )}
    </div>
  );
}
