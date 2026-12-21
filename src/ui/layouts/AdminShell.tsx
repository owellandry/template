import { Suspense } from "react";
import { Link, NavLink, Outlet } from "react-router-dom";
import { brand } from "@/domain/shared/brand";
import { useShop } from "@/application/shop/shop-context";
import { CommandPalette } from "@/ui/components/CommandPalette";

const links = [
  ["/admin", "Resumen"],
  ["/admin/pedidos", "Pedidos"],
  ["/admin/productos", "Piezas"],
  ["/admin/proveedores", "Proveedores"],
  ["/admin/cupones", "Cupones"],
  ["/admin/informes", "Informes"],
  ["/admin/equipo", "Equipo"],
  ["/admin/auditoria", "Auditoría"],
  ["/admin/ajustes", "Ajustes"],
];

export function AdminShell() {
  const { email, orders, signOut } = useShop();
  const pending = orders.filter((order) => order.status === "nuevo" || order.status === "pagado").length;

  return (
    <div className="backoffice">
      <aside className="rail" aria-label="Panel">
        <Link className="brand rail-brand" to="/admin">
          {brand.name}
        </Link>
        <p className="rail-kicker">Panel</p>
        <nav aria-label="Secciones del panel">
          {links.map(([path, label]) => (
            <NavLink key={path} to={path} end={path === "/admin"}>
              {label}
              {path === "/admin/pedidos" && pending > 0 ? (
                <>
                  <em aria-hidden="true">{pending}</em>
                  <span className="sr-only">{pending} pendientes</span>
                </>
              ) : null}
            </NavLink>
          ))}
          <Link to="/">Ver la tienda</Link>
          <p className="muted" style={{ margin: "8px 12px", fontSize: "0.75rem" }}>
            Ctrl/Cmd+K para buscar · ? atajos
          </p>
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
      <CommandPalette />
      <main className="admin-main" id="contenido" tabIndex={-1}>
        <div className="admin-wrap">
          <Suspense fallback={<p className="boot" role="status">Abriendo…</p>}>
            <Outlet />
          </Suspense>
        </div>
      </main>
    </div>
  );
}
