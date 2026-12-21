import { useEffect, useMemo, useState } from "react";
import { Field } from "@/ui/components/Field";
import { useShop } from "@/application/shop/shop-context";
import {
  AUDIT_ENTITIES,
  actionLabels,
  entityLabels,
  filterAudit,
  type AuditAction,
  type AuditEntity,
  type AuditEntry,
} from "@/domain/audit/audit";
import { useTitle } from "@/ui/hooks/use-title";

function when(iso: string): string {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? iso : date.toLocaleString("es-ES", { dateStyle: "short", timeStyle: "short" });
}

function summary(entry: AuditEntry): string {
  const parts = Object.entries(entry.diff).map(([key, value]) =>
    Array.isArray(value) ? `${key}: ${value[0]} → ${value[1]}` : `${key}: ${value}`,
  );
  return parts.join(" · ");
}

export function AuditPage() {
  useTitle("Auditoría");
  const { loadAudit } = useShop();
  const [entries, setEntries] = useState<AuditEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [entity, setEntity] = useState<AuditEntity | "">("");
  const [action, setAction] = useState<AuditAction | "">("");
  const [actor, setActor] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");

  useEffect(() => {
    let live = true;
    void loadAudit()
      .then((list) => {
        if (live) setEntries(list);
      })
      .catch((caught: unknown) => {
        if (live) setError(caught instanceof Error ? caught.message : "No pude cargar el registro.");
      })
      .finally(() => {
        if (live) setLoading(false);
      });
    return () => {
      live = false;
    };
  }, [loadAudit]);

  const shown = useMemo(
    () => filterAudit(entries, { entity, action, actor, from: from || null, to: to || null }),
    [entries, entity, action, actor, from, to],
  );

  return (
    <div className="page">
      <div className="admin-wrap">
        <div className="admin-page-header">
          <div>
            <p className="eyebrow">Registro</p>
            <h1>Auditoría</h1>
          </div>
        </div>
        <section className="form-section" aria-label="Filtros">
          <div className="report-filters">
            <Field label="Qué">
              <select value={entity} onChange={(event) => setEntity(event.target.value as AuditEntity | "")}>
                <option value="">Todo</option>
                {AUDIT_ENTITIES.map((key) => (
                  <option key={key} value={key}>{entityLabels[key]}</option>
                ))}
              </select>
            </Field>
            <Field label="Acción">
              <select value={action} onChange={(event) => setAction(event.target.value as AuditAction | "")}>
                <option value="">Todas</option>
                {(Object.keys(actionLabels) as AuditAction[]).map((key) => (
                  <option key={key} value={key}>{actionLabels[key]}</option>
                ))}
              </select>
            </Field>
            <Field label="Quién (correo)">
              <input value={actor} onChange={(event) => setActor(event.target.value)} />
            </Field>
            <Field label="Desde">
              <input type="date" value={from} onChange={(event) => setFrom(event.target.value)} />
            </Field>
            <Field label="Hasta">
              <input type="date" value={to} onChange={(event) => setTo(event.target.value)} />
            </Field>
          </div>
        </section>
        {error ? <p className="form-error" role="alert">{error}</p> : null}
        {loading ? (
          <p className="muted">Cargando…</p>
        ) : shown.length === 0 ? (
          <p className="empty">No hay cambios que coincidan.</p>
        ) : (
          <div className="admin-table-wrap">
            <table className="admin-table">
              <caption className="sr-only">Cambios hechos desde el panel, de más reciente a más antiguo</caption>
              <thead>
                <tr>
                  <th scope="col">Cuándo</th>
                  <th scope="col">Quién</th>
                  <th scope="col">Qué</th>
                  <th scope="col">Detalle</th>
                </tr>
              </thead>
              <tbody>
                {shown.map((entry) => (
                  <tr key={entry.id}>
                    <td>{when(entry.at)}</td>
                    <td>{entry.actor}</td>
                    <td>
                      {actionLabels[entry.action]} {entityLabels[entry.entity].toLowerCase()}
                      {entry.label ? <strong> {entry.label}</strong> : null}
                    </td>
                    <td className="audit-diff">{summary(entry) || "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <p className="muted">Se guardan los últimos 500 cambios. En Supabase los registran triggers de la base de datos; en la demo, la propia aplicación en este navegador.</p>
      </div>
    </div>
  );
}
