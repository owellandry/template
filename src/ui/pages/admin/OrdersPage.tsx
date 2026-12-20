import { useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { StatusPill } from "@/ui/components/visuals";
import { useShop } from "@/application/shop/shop-context";
import { euros } from "@/domain/shared/money";
import { formatDate } from "@/domain/shared/text";
import { useTitle } from "@/ui/hooks/use-title";
import type { OrderStatus } from "@/domain/order/order";
import { ordersToCsv } from "@/domain/order/order-csv";
import {
  bulkTargets,
  canBulkChange,
  filterOrders,
  orderFiltersToParams,
  parseOrderFilters,
  type OrderFilters,
} from "@/domain/order/order-filters";
import { requireReason, requiresReason } from "@/domain/order/order-rules";
import { statusMeta } from "@/ui/labels";

const filters: { id: OrderFilters["status"]; label: string }[] = [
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

function download(filename: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

export function OrdersPage() {
  useTitle("Pedidos");
  const { orders, updateOrder } = useShop();
  const [params, setParams] = useSearchParams();
  const current = useMemo(() => parseOrderFilters(params), [params]);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [target, setTarget] = useState<OrderStatus | "">("");
  const [reason, setReason] = useState("");
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const shown = useMemo(() => filterOrders(orders, current), [orders, current]);
  const chosen = shown.filter((order) => selected.has(order.id));
  const eligible = target ? chosen.filter((order) => canBulkChange(order, target)) : [];
  const allSelected = shown.length > 0 && chosen.length === shown.length;

  function setFilters(next: Partial<OrderFilters>) {
    setParams(orderFiltersToParams({ ...current, ...next }), { replace: true });
    setSelected(new Set());
    setConfirming(false);
  }

  function toggle(id: string) {
    const next = new Set(selected);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setSelected(next);
    setConfirming(false);
  }

  async function apply() {
    if (!target) return;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const note = requiresReason(target) ? requireReason(reason) : reason.trim();
      let done = 0;
      for (const order of eligible) {
        await updateOrder(order.id, {
          status: target,
          supplierRef: order.supplierRef || (target === "al_proveedor" ? order.number : ""),
          note,
        });
        done += 1;
      }
      setMessage(
        `${done} pedido${done === 1 ? "" : "s"} → ${statusMeta[target].label}.${
          chosen.length > done ? ` ${chosen.length - done} se dejaron como estaban.` : ""
        }`,
      );
      setSelected(new Set());
      setConfirming(false);
      setReason("");
      setTarget("");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "No pude cambiar los pedidos.");
    } finally {
      setBusy(false);
    }
  }

  function exportCsv() {
    const rows = chosen.length > 0 ? chosen : shown;
    download(`pedidos-${new Date().toISOString().slice(0, 10)}.csv`, ordersToCsv(rows));
  }

  return (
    <div className="page">
      <div className="admin-wrap">
        <div className="admin-page-header">
          <div>
            <p className="eyebrow">Pedidos</p>
            <h1>Lo que ha entrado</h1>
          </div>
          <button className="btn" type="button" onClick={exportCsv} disabled={shown.length === 0}>
            {chosen.length > 0 ? `Exportar ${chosen.length} a CSV` : "Exportar a CSV"}
          </button>
        </div>
        <div className="toolbar">
          <input
            value={current.query}
            onChange={(event) => setFilters({ query: event.target.value })}
            placeholder="Buscar número, nombre o correo"
            aria-label="Buscar pedidos"
          />
          <label className="field inline">
            <span>Desde</span>
            <input type="date" value={current.from} max={current.to || undefined} onChange={(event) => setFilters({ from: event.target.value })} />
          </label>
          <label className="field inline">
            <span>Hasta</span>
            <input type="date" value={current.to} min={current.from || undefined} onChange={(event) => setFilters({ to: event.target.value })} />
          </label>
        </div>
        <div className="chips">
          {filters.map((item) => (
            <button key={item.id} type="button" className={current.status === item.id ? "on" : ""} onClick={() => setFilters({ status: item.id })}>
              {item.label}
            </button>
          ))}
        </div>

        {chosen.length > 0 ? (
          <section className="bulk-bar" aria-label="Acciones en lote">
            <strong>{chosen.length} seleccionado{chosen.length === 1 ? "" : "s"}</strong>
            <select
              aria-label="Acción en lote"
              value={target}
              onChange={(event) => {
                setTarget(event.target.value as OrderStatus | "");
                setConfirming(false);
              }}
            >
              <option value="">Elige una acción…</option>
              {bulkTargets.map((entry) => (
                <option key={entry.status} value={entry.status}>
                  {entry.label}
                </option>
              ))}
            </select>
            {target ? (
              <button className="btn tiny solid" type="button" disabled={eligible.length === 0 || busy} onClick={() => setConfirming(true)}>
                Aplicar a {eligible.length}
              </button>
            ) : null}
            {target && eligible.length < chosen.length ? (
              <span className="muted">{chosen.length - eligible.length} no se pueden pasar a «{statusMeta[target].label}».</span>
            ) : null}
          </section>
        ) : null}
        {confirming && target ? (
          <div className="note-card stack" role="alertdialog" aria-label="Confirmar cambio en lote">
            <p>
              Vas a pasar <strong>{eligible.length}</strong> pedido{eligible.length === 1 ? "" : "s"} a <strong>{statusMeta[target].label}</strong>.
              {target === "cancelado" ? " Cancelar devuelve el stock y el uso del cupón." : ""}
            </p>
            <label className="field">
              <span>{requiresReason(target) ? "Motivo (obligatorio)" : "Nota para el historial (opcional)"}</span>
              <input value={reason} maxLength={300} onChange={(event) => setReason(event.target.value)} />
            </label>
            <div className="form-actions">
              <button className="btn solid" type="button" disabled={busy} onClick={() => void apply()}>
                {busy ? "Aplicando…" : "Confirmar"}
              </button>
              <button className="btn" type="button" disabled={busy} onClick={() => setConfirming(false)}>
                Volver
              </button>
            </div>
          </div>
        ) : null}
        {error ? <p className="form-error" role="alert">{error}</p> : null}
        {message ? <p className="banner" role="status">{message}</p> : null}

        {shown.length === 0 ? (
          <div className="empty-state">
            <p className="empty">No hay pedidos en esta vista.</p>
          </div>
        ) : (
          <div className="admin-table-wrap">
            <table className="admin-table">
              <thead>
                <tr>
                  <th scope="col">
                    <input
                      type="checkbox"
                      aria-label="Seleccionar todos los pedidos de la vista"
                      checked={allSelected}
                      onChange={() => setSelected(allSelected ? new Set() : new Set(shown.map((order) => order.id)))}
                    />
                  </th>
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
                      <input
                        type="checkbox"
                        aria-label={`Seleccionar ${order.number}`}
                        checked={selected.has(order.id)}
                        onChange={() => toggle(order.id)}
                      />
                    </td>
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
