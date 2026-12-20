import { Suspense, useEffect, useState } from "react";
import { Link, Outlet, useLocation } from "react-router-dom";
import { brand } from "@/domain/shared/brand";
import { useShop } from "@/application/shop/shop-context";

export function StoreShell() {
  const { cart, mode, error } = useShop();
  const [open, setOpen] = useState(false);
  const location = useLocation();
  const count = cart.reduce((sum, line) => sum + line.qty, 0);

  useEffect(() => {
    setOpen(false);
    window.scrollTo(0, 0);
  }, [location.pathname]);

  return (
    <div className="store">
      <p className="announcement">El taller envía directo a casa · 3 a 7 días · envío gratis desde 50 €</p>
      <header className="site-header">
        <div className="wrap header-row">
          <Link className="brand" to="/">
            {brand.name}
          </Link>
          <button
            className="menu-btn"
            type="button"
            aria-expanded={open}
            onClick={() => setOpen((value) => !value)}
          >
            Menú
          </button>
          <nav className={open ? "open" : ""}>
            <Link to="/catalogo">Catálogo</Link>
            <Link to="/seguimiento">Seguimiento</Link>
            <Link to="/cesta">
              Cesta{count > 0 ? ` (${count})` : ""}
            </Link>
          </nav>
        </div>
      </header>
      {error ? <p className="banner wrap">{error}</p> : null}
      <main id="contenido">
        <Suspense fallback={<p className="boot">Cargando…</p>}>
          <Outlet />
        </Suspense>
      </main>
      <footer className="site-footer">
        <div className="wrap footer-grid">
          <div>
            <p className="brand footer-brand">{brand.name}</p>
            <p>No hay almacén. Cobras el pedido y el taller lo manda a casa del cliente.</p>
          </div>
          <div className="footer-links">
            <Link to="/catalogo">Catálogo</Link>
            <Link to="/seguimiento">Seguir un pedido</Link>
            <Link to="/admin">Panel</Link>
          </div>
          {mode === "demo" ? <p className="muted">Demo: lo que vendas aquí se guarda solo en este navegador.</p> : null}
        </div>
      </footer>
    </div>
  );
}
