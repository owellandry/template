import { useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { lineProblems, lineKeyOf, quote } from "@/domain/pricing/pricing";
import { ProductVisual } from "@/ui/components/visuals";
import { useShop } from "@/application/shop/shop-context";
import { couponSummary } from "@/domain/coupon/coupon";
import { euros } from "@/domain/shared/money";
import { findVariant, maxQty, variantLabel } from "@/domain/product/stock";
import { useTitle } from "@/ui/hooks/use-title";

export function CartPage() {
  useTitle("Cesta");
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
      problem = error instanceof Error ? error.message : "No pude calcular la cesta.";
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
      setCouponError(caught instanceof Error ? caught.message : "No pude comprobar el cupón.");
    } finally {
      setChecking(false);
    }
  }

  return (
    <div className="wrap page narrow">
      <div className="section-head">
        <div>
          <p className="eyebrow">Cesta</p>
          <h1>Lo que te llevas</h1>
        </div>
        {lines.length > 0 && (
          <button className="btn" type="button" onClick={() => clearCart()}>
            Vaciar cesta
          </button>
        )}
      </div>
      {lines.length === 0 ? (
        <div className="empty-state">
          <p className="empty">La cesta está vacía.</p>
          <Link className="btn solid" to="/catalogo">
            Mirar el catálogo
          </Link>
        </div>
      ) : (
        <>
          <ul className="cart-list">
            {lines.map((line) => {
              const key = lineKeyOf({ productId: line.product.id, variantId: line.variantId });
              const lineProblem = problems.get(key);
              const unit = line.variant ? line.variant.priceCents : line.product.priceCents;
              const limit = maxQty(line.product, line.variant);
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
                                Dejar {limit}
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
                      aria-label="Menos"
                    >
                      −
                    </button>
                    <span>{line.qty}</span>
                    <button
                      type="button"
                      onClick={() => setQty(line.product.id, line.qty + 1, line.variantId)}
                      aria-label="Más"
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
          {problem && problems.size === 0 ? <p className="form-error">{problem}</p> : null}
          {problems.size > 0 ? (
            <p className="form-error" role="alert">
              Revisa la cesta: hay piezas que no tienen stock suficiente.
            </p>
          ) : null}
          <form className="coupon-box" onSubmit={(event) => void onCoupon(event)}>
            {coupon ? (
              <p className="coupon-ok">
                Cupón {coupon.code}: {couponSummary(coupon)}.{" "}
                <button className="btn tiny" type="button" onClick={() => removeCoupon()}>
                  Quitar
                </button>
              </p>
            ) : (
              <>
                <input
                  value={code}
                  onChange={(event) => setCode(event.target.value)}
                  placeholder="¿Tienes un cupón?"
                  aria-label="Código de cupón"
                  autoCapitalize="characters"
                />
                <button className="btn" type="submit" disabled={checking || !code.trim()}>
                  {checking ? "Comprobando…" : "Aplicar"}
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
                <span>Piezas</span>
                <span>{euros(priced.subtotalCents)}</span>
              </p>
              {priced.discountCents > 0 ? (
                <p>
                  <span>Descuento ({priced.coupon?.code})</span>
                  <span>−{euros(priced.discountCents)}</span>
                </p>
              ) : null}
              <p>
                <span>Envío (península)</span>
                <span>{priced.shippingCents === 0 ? "Gratis" : euros(priced.shippingCents)}</span>
              </p>
              <p className="total">
                <span>Total</span>
                <span>{euros(priced.totalCents)}</span>
              </p>
              <p className="muted" style={{ fontSize: "0.85rem" }}>
                El envío se ajusta a tu destino en el siguiente paso.
              </p>
              <Link
                className={`btn solid ${problem ? "disabled" : ""} w-full`}
                to={problem ? "/cesta" : "/pago"}
                aria-disabled={problem ? true : undefined}
              >
                Continuar al pago
              </Link>
            </div>
          ) : null}
        </>
      )}
    </div>
  );
}
