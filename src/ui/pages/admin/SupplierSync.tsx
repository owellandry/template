import { useCallback, useEffect, useMemo, useState } from "react";
import type { SupplierAccount, SupplierFeed } from "@/application/ports/supplier-portal";
import { useShop } from "@/application/shop/shop-context";
import { formatDate } from "@/domain/shared/text";
import { diffStock, isSuspiciousDiff, parseStockCsv, type StockTarget } from "@/domain/supplier/stock-feed";
import { Field } from "@/ui/components/Field";
import { useSupplierOps } from "@/ui/hooks/use-supplier-portal";

function stockText(value: number | null): string {
  return value === null ? "sin control" : String(value);
}

/** Cuentas del portal, feed CSV y carga manual de stock de un proveedor. */
export function SupplierSync({ supplierId }: { supplierId: string }) {
  const ops = useSupplierOps();
  const { reloadAdmin } = useShop();
  const [accounts, setAccounts] = useState<SupplierAccount[]>([]);
  const [feed, setFeed] = useState<SupplierFeed | null>(null);
  const [targets, setTargets] = useState<StockTarget[]>([]);
  const [email, setEmail] = useState("");
  const [url, setUrl] = useState("");
  const [enabled, setEnabled] = useState(true);
  const [csv, setCsv] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    if (!ops) return;
    try {
      const [nextAccounts, nextFeed, nextTargets] = await Promise.all([
        ops.listAccounts(supplierId).catch(() => []),
        ops.getFeed(supplierId).catch(() => null),
        ops.stockTargets(supplierId),
      ]);
      setAccounts(nextAccounts);
      setFeed(nextFeed);
      setUrl(nextFeed?.url ?? "");
      setEnabled(nextFeed?.enabled ?? true);
      setTargets(nextTargets);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "No pude leer los datos del proveedor.");
    }
  }, [ops, supplierId]);

  useEffect(() => {
    setMessage("");
    setError("");
    setCsv("");
    void load();
  }, [load]);

  const parsed = useMemo(() => (csv.trim() ? parseStockCsv(csv) : null), [csv]);
  const diff = useMemo(() => (parsed ? diffStock(targets, parsed.rows) : null), [parsed, targets]);
  const suspicious = diff ? isSuspiciousDiff(diff, targets.length) : false;

  async function run(action: () => Promise<void>, done: string) {
    setError("");
    setMessage("");
    try {
      await action();
      setMessage(done);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "No pude completar la acción.");
    }
  }

  if (!ops) return null;

  return (
    <section className="form-section stack" aria-labelledby="sync-titulo">
      <h2 id="sync-titulo">Portal y sincronización de stock</h2>
      <p className="muted">
        {ops.mode === "demo"
          ? "Simulación: el portal y los feeds funcionan en este navegador; el cron del Worker solo corre con Supabase."
          : "El portal usa cuentas de Supabase Auth ya registradas; el cron del Worker lee el feed cada noche."}
      </p>
      {error ? <p className="form-error" role="alert">{error}</p> : null}
      {message ? <p role="status">{message}</p> : null}

      <div className="note-card stack">
        <h3>Cuentas del portal (/proveedor)</h3>
        {accounts.length === 0 ? <p className="muted">Ninguna cuenta vinculada.</p> : null}
        <ul>
          {accounts.map((account) => (
            <li key={account.id}>
              {account.email}{" "}
              <button
                className="btn tiny"
                type="button"
                onClick={() => void run(async () => { await ops.unlinkAccount(account.id); await load(); }, "Cuenta desvinculada.")}
              >
                Desvincular
              </button>
            </li>
          ))}
        </ul>
        <Field label="Vincular una cuenta ya registrada (correo)">
          <input type="email" value={email} onChange={(event) => setEmail(event.target.value)} />
        </Field>
        <div className="form-actions">
          <button
            className="btn"
            type="button"
            disabled={!email.trim()}
            onClick={() => void run(async () => { await ops.linkAccount(email, supplierId); setEmail(""); await load(); }, "Cuenta vinculada.")}
          >
            Vincular
          </button>
        </div>
      </div>

      <div className="note-card stack">
        <h3>Feed CSV automático</h3>
        <p className="muted">Formato: <code>sku;stock;coste</code>, una fila por pieza o variante. Se descarga cada noche (máx. 512 KB).</p>
        <Field label="URL del feed (https)">
          <input type="url" value={url} onChange={(event) => setUrl(event.target.value)} placeholder="https://proveedor.example/stock.csv" />
        </Field>
        <label className="check">
          <input type="checkbox" checked={enabled} onChange={(event) => setEnabled(event.target.checked)} />
          Activo
        </label>
        {feed?.lastRunAt ? (
          <p className="muted">
            Última ejecución: {formatDate(feed.lastRunAt)} · {feed.lastStatus || "sin estado"} · {feed.lastChanges} cambios
          </p>
        ) : null}
        <div className="form-actions">
          <button className="btn" type="button" disabled={!url.trim()} onClick={() => void run(async () => { await ops.saveFeed(supplierId, url, enabled); await load(); }, "Feed guardado.")}>
            Guardar feed
          </button>
          {feed ? (
            <button className="btn" type="button" onClick={() => void run(async () => { await ops.removeFeed(supplierId); await load(); }, "Feed quitado.")}>
              Quitar feed
            </button>
          ) : null}
        </div>
      </div>

      <div className="note-card stack">
        <h3>Subir un CSV a mano</h3>
        <label className="field">
          <span>Archivo CSV</span>
          <input
            type="file"
            accept=".csv,text/csv,text/plain"
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (!file) return;
              if (file.size > 512 * 1024) {
                setError("El archivo supera 512 KB.");
                return;
              }
              void file.text().then((text) => {
                setError("");
                setConfirmed(false);
                setCsv(text);
              });
            }}
          />
        </label>
        <Field label="…o pega el contenido">
          <textarea rows={4} value={csv} onChange={(event) => { setConfirmed(false); setCsv(event.target.value); }} placeholder={"sku;stock;coste\nBL-JARRA;12;9,50"} />
        </Field>
        {parsed && diff ? (
          <div className="stack" aria-live="polite">
            <p>
              <strong>{diff.changes.length}</strong> cambios · {diff.unchanged} iguales · {diff.unknownSkus.length} SKU desconocidos · {diff.missing} piezas
              sin mencionar{parsed.issues.length > 0 ? ` · ${parsed.issues.length} filas con problemas` : ""}
            </p>
            {parsed.issues.length > 0 ? (
              <ul className="form-error">
                {parsed.issues.slice(0, 8).map((issue) => (
                  <li key={`${issue.line}-${issue.message}`}>
                    {issue.line > 0 ? `Línea ${issue.line}: ` : ""}
                    {issue.message}
                  </li>
                ))}
              </ul>
            ) : null}
            {diff.unknownSkus.length > 0 ? <p className="muted">Desconocidos: {diff.unknownSkus.slice(0, 10).join(", ")}{diff.unknownSkus.length > 10 ? "…" : ""}</p> : null}
            {diff.changes.length > 0 ? (
              <div className="admin-table-wrap">
                <table className="admin-table">
                  <thead>
                    <tr>
                      <th scope="col">Pieza</th>
                      <th scope="col">Stock</th>
                      <th scope="col">Coste</th>
                    </tr>
                  </thead>
                  <tbody>
                    {diff.changes.slice(0, 50).map((change) => (
                      <tr key={`${change.kind}-${change.id}`}>
                        <td>{change.name} <span className="muted">({change.sku})</span></td>
                        <td>{stockText(change.stockFrom)} → {stockText(change.stockTo)}</td>
                        <td>{(change.costFrom / 100).toFixed(2)} → {(change.costTo / 100).toFixed(2)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {diff.changes.length > 50 ? <p className="muted">Se muestran 50 de {diff.changes.length}.</p> : null}
              </div>
            ) : null}
            {suspicious ? (
              <label className="check">
                <input type="checkbox" checked={confirmed} onChange={(event) => setConfirmed(event.target.checked)} />
                Cambia casi todo el catálogo del proveedor; confirmo que el archivo es correcto.
              </label>
            ) : null}
            <div className="form-actions">
              <button
                className="btn solid"
                type="button"
                disabled={diff.changes.length === 0 || (suspicious && !confirmed)}
                onClick={() =>
                  void run(async () => {
                    const count = await ops.applyStock(supplierId, diff.changes);
                    setCsv("");
                    await load();
                    await reloadAdmin();
                    setMessage(`Aplicados ${count} cambios.`);
                  }, "")
                }
              >
                Aplicar {diff.changes.length} cambios
              </button>
            </div>
          </div>
        ) : null}
      </div>
    </section>
  );
}
