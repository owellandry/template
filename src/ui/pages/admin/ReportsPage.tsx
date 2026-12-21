import { useMemo, useState } from "react";
import { BarChart, HBarChart } from "@/ui/components/charts";
import { Field } from "@/ui/components/Field";
import { useShop } from "@/application/shop/shop-context";
import {
  monthLabel,
  monthlyReport,
  ordersInRange,
  rangeProblem,
  salesBySupplier,
  topProducts,
  totals,
  type DateRange,
} from "@/domain/reports/reports";
import { euros } from "@/domain/shared/money";
import { useTitle } from "@/ui/hooks/use-title";

type Metric = "revenue" | "orders" | "margin" | "ticket";

const metricLabels: Record<Metric, string> = {
  revenue: "Ventas",
  orders: "Pedidos",
  margin: "Margen",
  ticket: "Ticket medio",
};

export function ReportsPage() {
  useTitle("Informes");
  const { orders, suppliers } = useShop();
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [metric, setMetric] = useState<Metric>("revenue");
  const range: DateRange = { from: from || null, to: to || null };
  const problem = rangeProblem(range);
  const safeRange: DateRange = problem ? { from: null, to: null } : range;

  const live = useMemo(() => ordersInRange(orders, safeRange), [orders, safeRange.from, safeRange.to]);
  const summary = totals(live);
  const months = useMemo(() => monthlyReport(orders, safeRange), [orders, safeRange.from, safeRange.to]);
  const byUnits = useMemo(() => topProducts(orders, "units", 5, safeRange), [orders, safeRange.from, safeRange.to]);
  const byMargin = useMemo(() => topProducts(orders, "margin", 5, safeRange), [orders, safeRange.from, safeRange.to]);
  const bySupplier = useMemo(() => salesBySupplier(orders, suppliers, safeRange), [orders, suppliers, safeRange.from, safeRange.to]);

  const monthValue = (row: (typeof months)[number]) =>
    metric === "revenue" ? row.revenueCents : metric === "orders" ? row.orders : metric === "margin" ? row.marginCents : row.avgTicketCents;
  const monthDisplay = (row: (typeof months)[number]) => (metric === "orders" ? String(row.orders) : euros(monthValue(row)));

  return (
    <div className="page">
      <div className="admin-wrap">
        <div className="admin-page-header">
          <div>
            <p className="eyebrow">Números</p>
            <h1>Informes</h1>
          </div>
        </div>

        <section className="form-section" aria-label="Filtros">
          <div className="report-filters">
            <Field label="Desde">
              <input type="date" value={from} max={to || undefined} onChange={(event) => setFrom(event.target.value)} />
            </Field>
            <Field label="Hasta">
              <input type="date" value={to} min={from || undefined} onChange={(event) => setTo(event.target.value)} />
            </Field>
            <Field label="Gráfica por mes">
              <select value={metric} onChange={(event) => setMetric(event.target.value as Metric)}>
                {(Object.keys(metricLabels) as Metric[]).map((key) => (
                  <option key={key} value={key}>
                    {metricLabels[key]}
                  </option>
                ))}
              </select>
            </Field>
            <button className="btn tiny" type="button" onClick={() => { setFrom(""); setTo(""); }}>
              Quitar filtros
            </button>
          </div>
          {problem ? <p className="form-error" role="alert">{problem}</p> : null}
          <p className="muted">Cuentan los pedidos que siguen vivos (sin cancelados ni reembolsados). El margen es subtotal menos descuento menos coste de las piezas.</p>
        </section>

        <div className="stats">
          <article className="stat"><span>Ventas</span><b>{euros(summary.revenueCents)}</b></article>
          <article className="stat"><span>Pedidos</span><b>{summary.orders}</b></article>
          <article className="stat"><span>Ticket medio</span><b>{euros(summary.avgTicketCents)}</b></article>
          <article className="stat"><span>Margen</span><b>{euros(summary.marginCents)}</b></article>
        </div>

        <section className="form-section">
          <h2>Por mes</h2>
          {months.length === 0 ? (
            <p className="empty">No hay pedidos en este rango.</p>
          ) : (
            <>
              <BarChart
                title={`${metricLabels[metric]} por mes`}
                description={`Barras con ${metricLabels[metric].toLowerCase()} de cada mes entre ${monthLabel(months[0]?.month ?? "")} y ${monthLabel(months[months.length - 1]?.month ?? "")}. Los mismos datos están en la tabla de abajo.`}
                data={months.map((row) => ({ label: monthLabel(row.month), value: Math.max(0, monthValue(row)), display: monthDisplay(row) }))}
              />
              <div className="admin-table-wrap">
                <table className="admin-table">
                  <caption className="sr-only">Ventas, pedidos, ticket medio y margen por mes</caption>
                  <thead>
                    <tr>
                      <th scope="col">Mes</th>
                      <th scope="col">Ventas</th>
                      <th scope="col">Pedidos</th>
                      <th scope="col">Ticket medio</th>
                      <th scope="col">Margen</th>
                    </tr>
                  </thead>
                  <tbody>
                    {months.map((row) => (
                      <tr key={row.month}>
                        <th scope="row">{monthLabel(row.month)}</th>
                        <td>{euros(row.revenueCents)}</td>
                        <td>{row.orders}</td>
                        <td>{euros(row.avgTicketCents)}</td>
                        <td>{euros(row.marginCents)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </section>

        <div className="admin-grid">
          <section className="form-section">
            <h2>Top piezas por unidades</h2>
            {byUnits.length === 0 ? <p className="empty">Sin ventas.</p> : (
              <>
                <HBarChart
                  title="Piezas más vendidas por unidades"
                  description="Barras horizontales con las unidades vendidas de cada pieza. Tabla debajo."
                  data={byUnits.map((row) => ({ label: row.name, value: row.units, display: String(row.units) }))}
                />
                <div className="admin-table-wrap">
                  <table className="admin-table">
                    <caption className="sr-only">Piezas por unidades vendidas</caption>
                    <thead><tr><th scope="col">Pieza</th><th scope="col">Unidades</th><th scope="col">Ventas</th></tr></thead>
                    <tbody>
                      {byUnits.map((row) => (
                        <tr key={row.productId}><th scope="row">{row.name}</th><td>{row.units}</td><td>{euros(row.revenueCents)}</td></tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </section>
          <section className="form-section">
            <h2>Top piezas por margen</h2>
            {byMargin.length === 0 ? <p className="empty">Sin ventas.</p> : (
              <>
                <HBarChart
                  title="Piezas con más margen"
                  description="Barras horizontales con el margen que ha dejado cada pieza. Tabla debajo."
                  data={byMargin.map((row) => ({ label: row.name, value: Math.max(0, row.marginCents), display: euros(row.marginCents) }))}
                />
                <div className="admin-table-wrap">
                  <table className="admin-table">
                    <caption className="sr-only">Piezas por margen</caption>
                    <thead><tr><th scope="col">Pieza</th><th scope="col">Margen</th><th scope="col">Unidades</th></tr></thead>
                    <tbody>
                      {byMargin.map((row) => (
                        <tr key={row.productId}><th scope="row">{row.name}</th><td>{euros(row.marginCents)}</td><td>{row.units}</td></tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </section>
        </div>

        <section className="form-section">
          <h2>Ventas por proveedor</h2>
          {bySupplier.length === 0 ? <p className="empty">Sin ventas.</p> : (
            <>
              <HBarChart
                title="Ventas por proveedor"
                description="Barras horizontales con lo vendido de cada proveedor. Tabla debajo."
                data={bySupplier.map((row) => ({ label: row.name, value: row.revenueCents, display: euros(row.revenueCents) }))}
              />
              <div className="admin-table-wrap">
                <table className="admin-table">
                  <caption className="sr-only">Ventas, coste y margen por proveedor</caption>
                  <thead>
                    <tr><th scope="col">Proveedor</th><th scope="col">Unidades</th><th scope="col">Ventas</th><th scope="col">Coste</th><th scope="col">Margen</th></tr>
                  </thead>
                  <tbody>
                    {bySupplier.map((row) => (
                      <tr key={row.supplierId}>
                        <th scope="row">{row.name}</th><td>{row.units}</td><td>{euros(row.revenueCents)}</td><td>{euros(row.costCents)}</td><td>{euros(row.marginCents)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </section>
      </div>
    </div>
  );
}
