import { useEffect, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { Field } from "@/ui/components/Field";
import { useShop } from "@/application/shop/shop-context";
import { useTitle } from "@/ui/hooks/use-title";
import type { OrderEvent } from "@/domain/order/order";
import { euros } from "@/domain/shared/money";
import { formatDate } from "@/domain/shared/text";
import { SupplierSync } from "./SupplierSync";
import { ordersOfSupplier, supplierStats } from "@/domain/supplier/supplier-stats";
import type { SupplierInput } from "@/domain/supplier/supplier";

const empty: SupplierInput = {
  name: "",
  contactEmail: "",
  country: "España",
  leadDays: 5,
  notes: "",
  active: true,
};

export function SuppliersPage() {
  useTitle("Proveedores");
  const { suppliers, products, saveSupplier, deleteSupplier, orders, orderEvents } = useShop();
  const [events, setEvents] = useState<OrderEvent[]>([]);

  useEffect(() => {
    let live = true;
    void orderEvents().then(
      (list) => live && setEvents(list),
      () => live && setEvents([]),
    );
    return () => {
      live = false;
    };
  }, [orderEvents, orders]);
  const [draft, setDraft] = useState<SupplierInput>(empty);
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  function edit(id: string) {
    const supplier = suppliers.find((entry) => entry.id === id);
    if (!supplier) return;
    setDraft({
      id: supplier.id,
      name: supplier.name,
      contactEmail: supplier.contactEmail,
      country: supplier.country,
      leadDays: supplier.leadDays,
      notes: supplier.notes,
      active: supplier.active,
    });
    setError("");
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setPending(true);
    setError("");
    try {
      await saveSupplier({ ...draft, leadDays: Number(draft.leadDays) });
      setDraft(empty);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "No pude guardar el proveedor.");
    } finally {
      setPending(false);
    }
  }

  async function onDelete() {
    if (!draft.id) return;
    setPending(true);
    setError("");
    try {
      await deleteSupplier(draft.id);
      setDraft(empty);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "No pude borrar el proveedor.");
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="page">
      <p className="eyebrow">Dropshipping</p>
      <h1>Proveedores</h1>
      <p className="lede">Cada pieza sale de un taller. Si archivas uno, sus piezas se ocultan de la tienda.</p>
      <div className="split">
        <ul className="admin-cards">
          {suppliers.map((supplier) => {
            const count = products.filter((product) => product.supplierId === supplier.id).length;
            return (
              <li key={supplier.id}>
                <button type="button" className="admin-card text" onClick={() => edit(supplier.id)}>
                  <div>
                    <h2>{supplier.name}</h2>
                    <p className="muted">
                      {supplier.country} · {supplier.leadDays} días · {count} piezas
                      {supplier.active ? "" : " · archivado"}
                    </p>
                    <p>{supplier.contactEmail}</p>
                  </div>
                </button>
              </li>
            );
          })}
        </ul>
        <form className="note-card stack" onSubmit={(event) => void onSubmit(event)}>
          <h2>{draft.id ? "Editar taller" : "Nuevo taller"}</h2>
          <Field label="Nombre">
            <input value={draft.name} onChange={(event) => setDraft({ ...draft, name: event.target.value })} required />
          </Field>
          <Field label="Correo de pedidos">
            <input
              type="email"
              value={draft.contactEmail}
              onChange={(event) => setDraft({ ...draft, contactEmail: event.target.value })}
              required
            />
          </Field>
          <div className="two">
            <Field label="País">
              <input value={draft.country} onChange={(event) => setDraft({ ...draft, country: event.target.value })} required />
            </Field>
            <Field label="Días habituales">
              <input
                type="number"
                min={1}
                max={90}
                value={draft.leadDays}
                onChange={(event) => setDraft({ ...draft, leadDays: Number(event.target.value) })}
              />
            </Field>
          </div>
          <Field label="Cómo pedirles">
            <textarea value={draft.notes} onChange={(event) => setDraft({ ...draft, notes: event.target.value })} />
          </Field>
          <label className="check">
            <input
              type="checkbox"
              checked={draft.active}
              onChange={(event) => setDraft({ ...draft, active: event.target.checked })}
            />
            Activo. Si lo quitas, sus piezas dejan de verse.
          </label>
          {error ? <p className="form-error" role="alert">{error}</p> : null}
          <div className="hero-actions">
            <button className="btn solid" type="submit" disabled={pending}>
              {pending ? "Guardando…" : "Guardar"}
            </button>
            {draft.id ? (
              <button className="btn" type="button" onClick={() => setDraft(empty)}>
                Nuevo
              </button>
            ) : null}
            {draft.id ? (
              <button className="btn danger" type="button" disabled={pending} onClick={() => void onDelete()}>
                Borrar
              </button>
            ) : null}
          </div>
        </form>
      </div>
      {draft.id ? <SupplierSync supplierId={draft.id} /> : null}
      {draft.id ? <SupplierHistory supplierId={draft.id} orders={orders} events={events} /> : null}
    </div>
  );
}

function SupplierHistory({
  supplierId,
  orders,
  events,
}: {
  supplierId: string;
  orders: ReturnType<typeof useShop>["orders"];
  events: OrderEvent[];
}) {
  const stats = supplierStats(orders, events, supplierId);
  const own = ordersOfSupplier(orders, supplierId);
  return (
    <section className="form-section">
      <h2>Histórico del taller</h2>
      <p>
        {stats.orderCount} pedido{stats.orderCount === 1 ? "" : "s"} · ventas {euros(stats.salesCents)} · coste {euros(stats.costCents)} · plazo real{" "}
        {stats.avgLeadDays === null
          ? "sin datos todavía"
          : `${stats.avgLeadDays.toLocaleString("es-ES")} días de media (${stats.measured} pedido${stats.measured === 1 ? "" : "s"})`}
      </p>
      <p className="muted">El plazo real cuenta desde que se le manda el pedido por email hasta que pasa a «En tránsito».</p>
      {own.length === 0 ? (
        <p className="empty">Todavía no tiene pedidos.</p>
      ) : (
        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead>
              <tr>
                <th scope="col">Pedido</th>
                <th scope="col">Fecha</th>
                <th scope="col">Enviado al taller</th>
                <th scope="col">Importe</th>
              </tr>
            </thead>
            <tbody>
              {own.map((order) => (
                <tr key={order.id}>
                  <td>
                    <Link to={`/admin/pedidos/${order.id}`}>{order.number}</Link>
                  </td>
                  <td>{formatDate(order.createdAt)}</td>
                  <td>{order.supplierSentAt ? formatDate(order.supplierSentAt) : "—"}</td>
                  <td>
                    {euros(
                      order.items
                        .filter((item) => item.supplierId === supplierId)
                        .reduce((sum, item) => sum + item.unitPriceCents * item.qty, 0),
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
