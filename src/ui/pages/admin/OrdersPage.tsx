import { useState } from "react";
import { Link } from "react-router-dom";
import { StatusPill } from "@/ui/components/visuals";
import { useShop } from "@/application/shop/shop-context";
import { euros } from "@/domain/shared/money";
import { formatDate } from "@/domain/shared/text";
import { useTitle } from "@/ui/hooks/use-title";
import type { OrderStatus } from "@/domain/order/order";

const filters: { id: "todos" | OrderStatus; label: string }[] = [
  { id: "todos", label: "Todos" },
  { id: "nuevo", label: "Por cobrar" },
  { id: "pagado", label: "Por mandar" },
  { id: "al_proveedor", label: "Con el proveedor" },
  { id: "en_transito", label: "En tránsito" },
  { id: "entregado", label: "Entregados" },
  { id: "cancelado", label: "Cancelados" },
  { id: "devolucion", label: "Devoluciones" },
  { id: "reembolsado", label: "Reembolsados" },
];

export function OrdersPage() {
  useTitle("Pedidos");
  const { orders } = useShop();
  const [filter, setFilter] = useState<(typeof filters)[number]["id"]>("todos");
  const [query, setQuery] = useState("");
  const shown = orders.filter((order) => {
    const matchesFilter = filter === "todos" || order.status === filter;
    const haystack = `${order.number} ${order.customerName} ${order.customerEmail} ${order.city}`.toLowerCase();
    return matchesFilter && haystack.includes(query.trim().toLowerCase());
  });

  return (
    <div className="page">
      <div className="admin-wrap">
        <div className="admin-page-header">
          <div>
            <p className="eyebrow">Pedidos</p>
            <h1>Lo que ha entrado</h1>
          </div>
        </div>
        <div className="toolbar">
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Buscar número, nombre o ciudad"
            aria-label="Buscar pedidos"
          />
        </div>
        <div className="chips">
          {filters.map((item) => (
            <button key={item.id} type="button" className={filter === item.id ? "on" : ""} onClick={() => setFilter(item.id)}>
              {item.label}
            </button>
          ))}
        </div>
        {shown.length === 0 ? (
          <div className="empty-state">
            <p className="empty">No hay pedidos en esta vista.</p>
          </div>
        ) : (
          <div className="admin-table-wrap">
            <table className="admin-table">
              <thead>
                <tr>
                  <th scope="col">Número</th>
                  <th scope="col">Cliente</th>
                  <th scope="col">Ciudad</th>
                  <th scope="col">Estado</th>
                  <th scope="col">Total</th>
                  <th scope="col">Fecha</th>
                </tr>
              </thead>
              <tbody>
                {shown.map((order) => (
                  <tr key={order.id}>
                    <td>
                      <Link to={`/admin/pedidos/${order.id}`}>{order.number}</Link>
                    </td>
                    <td>{order.customerName}</td>
                    <td>{order.city}</td>
                    <td><StatusPill status={order.status} /></td>
                    <td>{euros(order.totalCents)}</td>
                    <td>{formatDate(order.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
