import { Link } from "react-router-dom";
import { StatusPill } from "@/ui/components/visuals";
import { useShop } from "@/application/shop/shop-context";
import { euros } from "@/domain/shared/money";
import { formatDate } from "@/domain/shared/text";
import { useTitle } from "@/ui/hooks/use-title";
import type { Order } from "@/domain/order/order";

function Queue({ title, hint, orders, cta }: { title: string; hint: string; orders: Order[]; cta?: string }) {
  return (
    <section className="form-section queue">
      <div className="admin-page-header">
        <div>
          <h2>{title}</h2>
          <p className="muted">{hint}</p>
        </div>
        {cta && (
          <Link className="btn solid" to={cta}>
            Ver todos
          </Link>
        )}
      </div>
      {orders.length === 0 ? (
        <p className="empty">Nada pendiente.</p>
      ) : (
        <ul>
          {orders.map((order) => (
            <li key={order.id}>
              <Link to={`/admin/pedidos/${order.id}`}>
                <strong>{order.number}</strong>
                <span>
                  {order.customerName} · {euros(order.totalCents)} · {formatDate(order.createdAt)}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export function DashboardPage() {
  useTitle("Resumen");
  const { orders } = useShop();
  const alive = orders.filter((order) => order.status !== "cancelado" && order.status !== "reembolsado");
  const revenue = alive.reduce((sum, order) => sum + order.totalCents, 0);
  const margin = alive.reduce((sum, order) => sum + (order.subtotalCents - order.discountCents - order.costCents), 0);
  const toCharge = orders.filter((order) => order.status === "nuevo");
  const toSend = orders.filter((order) => order.status === "pagado");

  return (
    <div className="page">
      <div className="admin-wrap">
        <div className="admin-page-header">
          <div>
            <p className="eyebrow">Hoy</p>
            <h1>Qué hay que hacer</h1>
          </div>
        </div>
        <div className="stats">
          <article className="stat">
            <span>Ingresos</span>
            <b>{euros(revenue)}</b>
          </article>
          <article className="stat">
            <span>Margen de las piezas</span>
            <b>{euros(margin)}</b>
          </article>
          <article className="stat">
            <span>Por cobrar</span>
            <b>{toCharge.length}</b>
          </article>
          <article className="stat">
            <span>Por mandar al proveedor</span>
            <b>{toSend.length}</b>
          </article>
        </div>
        <div className="queues">
          <Queue
            title="Por cobrar"
            hint="Pedidos nuevos. El taller todavía no tiene que saber de ellos."
            orders={toCharge}
          />
          <Queue
            title="Por mandar al proveedor"
            hint="Ya están pagados. Copia el pedido y mándalo al taller."
            orders={toSend}
            cta="/admin/pedidos"
          />
        </div>
        <section className="form-section">
          <div className="admin-page-header">
            <div>
              <h2>Últimos pedidos</h2>
            </div>
            <Link to="/admin/pedidos">Ver todos</Link>
          </div>
          {orders.length === 0 ? (
            <p className="empty">Todavía no hay pedidos.</p>
          ) : (
            <div className="admin-table-wrap">
              <table className="admin-table">
                <thead>
                  <tr>
                    <th scope="col">Número</th>
                    <th scope="col">Cliente</th>
                    <th scope="col">Estado</th>
                    <th scope="col">Total</th>
                    <th scope="col">Fecha</th>
                  </tr>
                </thead>
                <tbody>
                  {orders.slice(0, 8).map((order) => (
                    <tr key={order.id}>
                      <td>
                        <Link to={`/admin/pedidos/${order.id}`}>{order.number}</Link>
                      </td>
                      <td>{order.customerName}</td>
                      <td><StatusPill status={order.status} /></td>
                      <td>{euros(order.totalCents)}</td>
                      <td>{formatDate(order.createdAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
