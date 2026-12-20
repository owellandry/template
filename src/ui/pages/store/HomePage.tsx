import { Link } from "react-router-dom";
import { ProductCard } from "@/ui/components/visuals";
import { useTitle } from "@/ui/hooks/use-title";
import { euros } from "@/domain/shared/money";
import { leadText } from "@/domain/shared/text";
import { useShop } from "@/application/shop/shop-context";

export function HomePage() {
  useTitle();
  const { ready, products } = useShop();
  const visible = products.filter((product) => product.active);
  const featured = visible.filter((product) => product.featured).slice(0, 4);
  const hero = featured[0];

  return (
    <div className="wrap page">
      <section className="hero">
        <div>
          <p className="eyebrow">Tienda pequeña · sin almacén</p>
          <h1>Cosas pequeñas, hechas por alguien.</h1>
          <p className="lede">
            Eliges la pieza, pagas aquí, y el taller que la hace la manda a casa. Tú no compras stock ni guardas cajas.
          </p>
          <div className="hero-actions">
            <Link className="btn solid" to="/catalogo">
              Ver las piezas
            </Link>
            <Link className="btn" to="/seguimiento">
              Seguir un pedido
            </Link>
          </div>
          <p className="muted" style={{ marginTop: "1.2rem", fontSize: "0.92rem" }}>
            Envío 4,90 € · Gratis desde 50 € · Pago por transferencia o contra entrega
          </p>
        </div>
        {hero ? (
          <Link className="ticket" to={`/producto/${hero.slug}`} aria-label={hero.name}>
            <p className="eyebrow">Ahora en la mesa</p>
            <strong>{hero.name}</strong>
            <span>{leadText(hero.leadDays)}</span>
            <b>{euros(hero.priceCents)}</b>
          </Link>
        ) : null}
      </section>

      <section className="steps">
        <article>
          <span>01</span>
          <h2>Eliges</h2>
          <p>Cada pieza lleva el plazo del taller que la fabrica, no un almacén inventado.</p>
        </article>
        <article>
          <span>02</span>
          <h2>Pagas</h2>
          <p>Transferencia o contra entrega. El pedido queda anotado con tu dirección.</p>
        </article>
        <article>
          <span>03</span>
          <h2>El taller envía</h2>
          <p>Desde el panel se copia el pedido al proveedor, con su SKU y sin tu precio de venta.</p>
        </article>
      </section>

      <section>
        <div className="section-head">
          <h2>En la mesa</h2>
          <Link to="/catalogo">Ver todo</Link>
        </div>
        {!ready ? <p className="muted">Cargando la tienda…</p> : null}
        {ready && featured.length === 0 ? (
          <div className="empty-state">
            <p className="empty">Todavía no hay piezas destacadas.</p>
            <Link className="btn solid" to="/catalogo">
              Ir al catálogo
            </Link>
          </div>
        ) : null}
        {ready && featured.length > 0 ? (
          <div className="product-grid">
            {featured.map((product) => (
              <ProductCard key={product.id} product={product} />
            ))}
          </div>
        ) : null}
      </section>
    </div>
  );
}
