import { Suspense } from "react";
import { Link, NavLink, Outlet } from "react-router-dom";
import { brand } from "@/domain/shared/brand";
import { useShop } from "@/application/shop/shop-context";

const links = [
  ["/admin", "Resumen"],
  ["/admin/pedidos", "Pedidos"],
  ["/admin/productos", "Piezas"],
  ["/admin/proveedores", "Proveedores"],
  ["/admin/cupones", "Cupones"],
  ["/admin/ajustes", "Ajustes"],
];

export function AdminShell() {
  const { email, orders, signOut } = useShop();
  const pending = orders.filter((order) => order.status === "nuevo" || order.status === "pagado").length;

  return (
    <div className="backoffice">
      <aside className="rail">
        <Link className="brand rail-brand" to="/admin">
          {brand.name}
        </Link>
        <p className="rail-kicker">Panel</p>
        <nav>
          {links.map(([path, label]) => (
            <NavLink key={path} to={path} end={path === "/admin"}>
              {label}
              {path === "/admin/pedidos" && pending > 0 ? <em>{pending}</em> : null}
            </NavLink>
          ))}
          <Link to="/">Ver la tienda</Link>
        </nav>
        <div className="rail-account">
          <p className="rail-email" title={email ?? undefined}>
            {email ?? "Sin sesión"}
          </p>
          <button className="btn tiny light" type="button" onClick={() => void signOut()}>
            Salir
          </button>
        </div>
      </aside>
      <div className="admin-main">
        <div className="admin-wrap">
          <Suspense fallback={<p className="boot">Abriendo…</p>}>
            <Outlet />
          </Suspense>
        </div>
      </div>
    </div>
  );
}
