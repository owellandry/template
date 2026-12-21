import { Suspense, useEffect, useRef, useState } from "react";
import { Link, NavLink, Outlet } from "react-router-dom";
import { brand } from "@/domain/shared/brand";
import { useShop } from "@/application/shop/shop-context";
import { CommandPalette } from "@/ui/components/CommandPalette";
import { useAdminManifest, useOrderNotifications } from "@/ui/hooks/use-admin-pwa";

const links = [
  ["/admin", "Resumen"],
  ["/admin/pedidos", "Pedidos"],
  ["/admin/clientes", "Clientes"],
  ["/admin/productos", "Piezas"],
  ["/admin/proveedores", "Proveedores"],
  ["/admin/cupones", "Cupones"],
  ["/admin/informes", "Informes"],
  ["/admin/equipo", "Equipo"],
  ["/admin/auditoria", "Auditoría"],
  ["/admin/ajustes", "Ajustes"],
];

const SOUND_KEY = "casa-lote-order-sound";

function beep() {
  try {
    const context = new AudioContext();
    const oscillator = context.createOscillator();
    oscillator.frequency.value = 880;
    oscillator.connect(context.destination);
    oscillator.start();
    oscillator.stop(context.currentTime + 0.15);
    oscillator.onended = () => void context.close();
  } catch {
    // Sin audio disponible: el aviso visual basta.
  }
}

export function AdminShell() {
  const { email, orders, signOut, newOrders, clearNewOrders } = useShop();
  const [sound, setSound] = useState(() => {
    try {
      return localStorage.getItem(SOUND_KEY) === "on";
    } catch {
      return false;
    }
  });
  useAdminManifest();
  const browserNotices = useOrderNotifications(newOrders);
  const heard = useRef(0);
  useEffect(() => {
    if (sound && newOrders.length > heard.current) beep();
    heard.current = newOrders.length;
  }, [newOrders.length, sound]);

  function toggleSound() {
    const next = !sound;
    setSound(next);
    try {
      localStorage.setItem(SOUND_KEY, next ? "on" : "off");
    } catch {
      // Sin almacenamiento: dura lo que dure la pestaña.
    }
    if (next) beep();
  }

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
              {path === "/admin/pedidos" && newOrders.length > 0 ? (
                <span className="sr-only">, {newOrders.length} nuevos sin ver</span>
              ) : null}
            </NavLink>
          ))}
          <Link to="/">Ver la tienda</Link>
          <p className="muted" style={{ margin: "8px 12px", fontSize: "0.75rem" }}>
            Ctrl/Cmd+K para buscar · ? atajos
          </p>
        </nav>
        <div className="rail-account">
          <label className="check">
            <input type="checkbox" checked={sound} onChange={toggleSound} />
            Sonido con pedidos nuevos
          </label>
          {browserNotices.supported ? (
            <label className="check">
              <input type="checkbox" checked={browserNotices.enabled} onChange={() => void browserNotices.toggle()} />
              Avisos del navegador
            </label>
          ) : null}
          {browserNotices.permission === "denied" ? (
            <p className="muted" style={{ fontSize: "0.75rem" }}>
              Los avisos están bloqueados en el navegador.
            </p>
          ) : null}
          <p className="rail-email" title={email ?? undefined}>
            {email ?? "Sin sesión"}
          </p>
          <button className="btn tiny light" type="button" onClick={() => void signOut()}>
            Salir
          </button>
        </div>
      </aside>
      {newOrders.length > 0 ? (
        <div className="order-toast no-print" role="status" aria-live="polite">
          <strong>
            {newOrders.length === 1
              ? `Pedido nuevo: ${newOrders[0]?.number}`
              : `${newOrders.length} pedidos nuevos`}
          </strong>
          <Link to={newOrders.length === 1 ? `/admin/pedidos/${newOrders[0]?.id}` : "/admin/pedidos"} onClick={clearNewOrders}>
            Verlo
          </Link>
          <button className="btn tiny light" type="button" onClick={clearNewOrders}>
            Descartar
          </button>
        </div>
      ) : null}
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
