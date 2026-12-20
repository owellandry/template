import { useMemo } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { StatusPill } from "@/ui/components/visuals";
import { useShop } from "@/application/shop/shop-context";
import { aggregateCustomers, ordersOfCustomer, searchCustomers } from "@/domain/order/customers";
import { euros } from "@/domain/shared/money";
import { formatDate } from "@/domain/shared/text";
import { useTitle } from "@/ui/hooks/use-title";

export function CustomersPage() {
  useTitle("Clientes");
  const { orders } = useShop();
  const [params, setParams] = useSearchParams();
  const query = params.get("q") ?? "";
  const customers = useMemo(() => aggregateCustomers(orders), [orders]);
  const shown = useMemo(() => searchCustomers(customers, query), [customers, query]);

  return (
    <div className="page">
      <div className="admin-wrap">
        <div className="admin-page-header">
          <div>
            <p className="eyebrow">Clientes</p>
            <h1>Quién compra</h1>
          </div>
        </div>
        <p className="muted">Se agrupan por correo a partir de los pedidos. El total gastado no cuenta pedidos cancelados ni reembolsados.</p>
        <div className="toolbar">
          <input
            value={query}
            onChange={(event) => setParams(event.target.value ? { q: event.target.value } : {}, { replace: true })}
            placeholder="Buscar nombre, correo o teléfono"
            aria-label="Buscar clientes"
          />
        </div>
        {shown.length === 0 ? (
          <div className="empty-state">
            <p className="empty">No hay clientes en esta vista.</p>
          </div>
        ) : (
          <div className="admin-table-wrap">
            <table className="admin-table">
              <thead>
                <tr>
                  <th scope="col">Cliente</th>
                  <th scope="col">Correo</th>
                  <th scope="col">Pedidos</th>
                  <th scope="col">Gastado</th>
                  <th scope="col">Último pedido</th>
                </tr>
              </thead>
              <tbody>
                {shown.map((customer) => (
                  <tr key={customer.email}>
                    <td>
                      <Link to={`/admin/clientes/${encodeURIComponent(customer.email)}`}>{customer.name}</Link>
                    </td>
                    <td>{customer.email}</td>
                    <td>{customer.orderCount}</td>
                    <td>{euros(customer.totalSpentCents)}</td>
                    <td>{formatDate(customer.lastOrderAt)}</td>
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

export function CustomerPage() {
  const { email = "" } = useParams();
  const { orders } = useShop();
  const mine = useMemo(() => ordersOfCustomer(orders, email), [orders, email]);
  const summary = useMemo(() => aggregateCustomers(mine)[0], [mine]);
  useTitle(summary?.name ?? "Cliente");

  if (!summary) {
    return (
      <div className="page">
        <div className="admin-wrap">
          <h1>No hay pedidos de ese cliente.</h1>
          <Link to="/admin/clientes">Volver</Link>
        </div>
      </div>
    );
  }
  return (
    <div className="page">
      <div className="admin-wrap">
        <div className="admin-page-header">
          <div>
            <p className="eyebrow">
              <Link to="/admin/clientes">Clientes</Link>
            </p>
            <h1>{summary.name}</h1>
          </div>
        </div>
        <p>
          {summary.email}
          {summary.phone ? ` · ${summary.phone}` : ""}
          <br />
          <span className="muted">
            {summary.orderCount} pedido{summary.orderCount === 1 ? "" : "s"} · {euros(summary.totalSpentCents)} gastados
          </span>
        </p>
        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead>
              <tr>
                <th scope="col">Número</th>
                <th scope="col">Estado</th>
                <th scope="col">Total</th>
                <th scope="col">Fecha</th>
              </tr>
            </thead>
            <tbody>
              {mine.map((order) => (
                <tr key={order.id}>
                  <td>
                    <Link to={`/admin/pedidos/${order.id}`}>{order.number}</Link>
                  </td>
                  <td><StatusPill status={order.status} /></td>
                  <td>{euros(order.totalCents)}</td>
                  <td>{formatDate(order.createdAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
