import { Link } from "react-router-dom";
import { ProductVisual } from "@/components/visuals";
import { stockLabel } from "@/lib/labels";
import { marginPercent } from "@/lib/pricing";
import { useShop } from "@/lib/shop";
import { euros } from "@/lib/text";
import { useTitle } from "@/lib/title";

export function ProductsPage() {
  useTitle("Piezas");
  const { products, suppliers } = useShop();

  return (
    <div className="page">
      <div className="admin-wrap">
        <div className="admin-page-header">
          <div>
            <p className="eyebrow">Catálogo</p>
            <h1>Piezas</h1>
          </div>
          <Link className="btn solid" to="/admin/productos/nueva">
            Nueva pieza
          </Link>
        </div>
        {products.length === 0 ? (
          <div className="empty-state">
            <p className="empty">Todavía no hay piezas.</p>
          </div>
        ) : (
          <ul className="admin-cards">
            {products.map((product) => {
              const supplier = suppliers.find((entry) => entry.id === product.supplierId);
              return (
                <li key={product.id}>
                  <Link to={`/admin/productos/${product.id}`} className="admin-card visual">
                    <ProductVisual product={product} />
                    <div>
                      <h2>{product.name}</h2>
                      <p className="muted">
                        {supplier?.name ?? "Sin proveedor"} · {product.supplierSku} · {stockLabel[product.supplierStock]}
                        {product.active ? "" : " · oculta"}
                      </p>
                      <p>
                        Venta {euros(product.priceCents)} · coste {euros(product.costCents)} · margen{" "}
                        {marginPercent(product.priceCents, product.costCents)}%
                      </p>
                    </div>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
