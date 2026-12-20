import { Link } from "react-router-dom";
import { quote } from "@/domain/pricing/pricing";
import { ProductVisual } from "@/ui/components/visuals";
import { useShop } from "@/application/shop/shop-context";
import { euros } from "@/domain/shared/money";
import { useTitle } from "@/ui/hooks/use-title";

export function CartPage() {
  useTitle("Cesta");
  const { products, cart, setQty, clearCart } = useShop();
  const lines = cart
    .map((line) => {
      const product = products.find((entry) => entry.id === line.productId && entry.active);
      return product ? { ...line, product } : null;
    })
    .filter((line) => line !== null);

  let priced: ReturnType<typeof quote> | null = null;
  let problem = "";
  if (lines.length > 0) {
    try {
      priced = quote(
        products,
        lines.map((line) => ({ productId: line.product.id, qty: line.qty })),
      );
    } catch (error) {
      problem = error instanceof Error ? error.message : "No pude calcular la cesta.";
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
            {lines.map((line) => (
              <li key={line.product.id}>
                <div style={{ display: "flex", gap: 12, alignItems: "center" }}>
                  <ProductVisual product={line.product} alt={line.product.name} />
                  <div>
                    <strong>{line.product.name}</strong>
                    <p className="muted" style={{ margin: 0, fontSize: "0.88rem" }}>
                      {euros(line.product.priceCents)}
                    </p>
                  </div>
                </div>
                <div className="qty">
                  <button
                    type="button"
                    onClick={() => setQty(line.product.id, line.qty - 1)}
                    aria-label="Menos"
                  >
                    −
                  </button>
                  <span>{line.qty}</span>
                  <button
                    type="button"
                    onClick={() => setQty(line.product.id, line.qty + 1)}
                    aria-label="Más"
                  >
                    +
                  </button>
                </div>
                <b>{euros(line.product.priceCents * line.qty)}</b>
              </li>
            ))}
          </ul>
          {problem ? <p className="form-error">{problem}</p> : null}
          {priced ? (
            <div className="summary">
              <p>
                <span>Piezas</span>
                <span>{euros(priced.subtotalCents)}</span>
              </p>
              <p>
                <span>Envío</span>
                <span>{priced.shippingCents === 0 ? "Gratis" : euros(priced.shippingCents)}</span>
              </p>
              <p className="total">
                <span>Total</span>
                <span>{euros(priced.totalCents)}</span>
              </p>
              <Link
                className={`btn solid ${problem ? "disabled" : ""} w-full`}
                to={problem ? "/cesta" : "/pago"}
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
