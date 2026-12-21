import { useRef, useState } from "react";
import { useShop } from "@/application/shop/shop-context";
import type { ImportReport } from "@/application/ports/backup-repository";
import { backupFileName, parseBackup, serializeBackup, type BackupFile, type BackupPreview } from "@/domain/backup/backup";
import { ActionStatus, useAction } from "./use-action";

function download(name: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: "application/json" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

/** Exportar e importar el respaldo JSON, y restaurar la demo. */
export function BackupSettings() {
  const { mode, exportBackup, importBackup, resetDemo } = useShop();
  const exporting = useAction();
  const importing = useAction();
  const reset = useAction();
  const input = useRef<HTMLInputElement>(null);
  const [problem, setProblem] = useState("");
  const [pending, setPending] = useState<{ backup: BackupFile; preview: BackupPreview } | null>(null);
  const [report, setReport] = useState<ImportReport | null>(null);

  async function onFile(file: File | undefined) {
    setProblem("");
    setPending(null);
    setReport(null);
    if (!file) return;
    if (file.size > 20 * 1024 * 1024) {
      setProblem("El archivo pesa demasiado (máximo 20 MB).");
      return;
    }
    const parsed = parseBackup(await file.text());
    if (!parsed.ok) {
      setProblem(parsed.problem);
      return;
    }
    setPending({ backup: parsed.backup, preview: parsed.preview });
  }

  function confirmImport() {
    if (!pending) return;
    const text =
      mode === "demo"
        ? "Esto sustituye todo lo que hay en la demo de este navegador (piezas, proveedores, cupones, ajustes y pedidos). ¿Seguimos?"
        : "Se actualizarán piezas, proveedores, cupones y ajustes con los del archivo. Los pedidos NO se importan. ¿Seguimos?";
    if (!window.confirm(text)) return;
    void importing.run(async () => {
      const result = await importBackup(pending.backup);
      setReport(result);
      setPending(null);
      if (input.current) input.current.value = "";
      return result.skipped.length > 0 ? "Importado con avisos." : "Respaldo importado.";
    });
  }

  return (
    <div className="settings-wrap">
      <section className="note-card stack">
        <h2>Exportar respaldo</h2>
        <p className="muted">
          Un archivo JSON con piezas, variantes, proveedores, cupones, ajustes y pedidos. Guárdalo en un sitio seguro: contiene datos de clientes.
          Para la copia completa de la base de datos, mira docs/backups.md.
        </p>
        <ActionStatus error={exporting.error} message={exporting.message} />
        <div className="hero-actions">
          <button
            className="btn solid"
            type="button"
            disabled={exporting.pending}
            onClick={() =>
              void exporting.run(async () => {
                const backup = await exportBackup();
                download(backupFileName(new Date()), serializeBackup(backup));
                return "Respaldo descargado.";
              })
            }
          >
            {exporting.pending ? "Preparando…" : "Descargar respaldo"}
          </button>
        </div>
      </section>

      <section className="note-card stack">
        <h2>Importar respaldo</h2>
        <p className="muted">
          {mode === "demo"
            ? "En la demo, importar sustituye todos los datos de este navegador."
            : "Con Supabase solo se importan piezas, proveedores, cupones y ajustes (upsert por id). Los pedidos no se importan."}
        </p>
        <label className="field">
          <span>Archivo de respaldo (.json)</span>
          <input ref={input} type="file" accept="application/json,.json" onChange={(event) => void onFile(event.target.files?.[0])} />
        </label>
        {problem ? <p className="form-error" role="alert">{problem}</p> : null}
        {pending ? (
          <div className="stack" aria-live="polite">
            <h3>Vista previa</h3>
            <ul>
              <li>{pending.preview.products} piezas</li>
              <li>{pending.preview.suppliers} proveedores</li>
              <li>{pending.preview.coupons} cupones</li>
              <li>
                {pending.preview.orders} pedidos{mode === "supabase" ? " (no se importarán)" : ""}
              </li>
              <li>Ajustes de envío, tarjeta y apariencia</li>
            </ul>
            <p className="muted">Exportado {pending.preview.exportedAt ? new Date(pending.preview.exportedAt).toLocaleString("es-ES") : "—"} · formato v{pending.preview.version} · origen {pending.preview.source}</p>
            {pending.preview.warnings.map((warning) => (
              <p key={warning} className="setup-note">{warning}</p>
            ))}
            <div className="hero-actions">
              <button className="btn solid" type="button" disabled={importing.pending} onClick={confirmImport}>
                {importing.pending ? "Importando…" : "Importar"}
              </button>
              <button className="btn" type="button" onClick={() => { setPending(null); if (input.current) input.current.value = ""; }}>
                Cancelar
              </button>
            </div>
          </div>
        ) : null}
        <ActionStatus error={importing.error} message={importing.message} />
        {report ? (
          <div className="stack">
            <p>
              {report.products} piezas, {report.suppliers} proveedores y {report.coupons} cupones
              {report.settings ? " y los ajustes" : ""}.
              {report.ordersSkipped > 0 ? ` ${report.ordersSkipped} pedidos no se importaron.` : ""}
            </p>
            {report.skipped.length > 0 ? (
              <ul>
                {report.skipped.map((line) => (
                  <li key={line}>{line}</li>
                ))}
              </ul>
            ) : null}
          </div>
        ) : null}
      </section>

      {mode === "demo" ? (
        <section className="note-card stack">
          <h2>Restaurar la demo</h2>
          <p>Vacía los cambios de este navegador y vuelve a los datos de ejemplo.</p>
          <ActionStatus error={reset.error} message={reset.message} />
          <div className="hero-actions">
            <button
              className="btn danger"
              type="button"
              disabled={reset.pending}
              onClick={() => {
                if (!window.confirm("Se perderán los cambios de la demo. ¿Seguro?")) return;
                void reset.run(async () => {
                  await resetDemo();
                  return "Datos de ejemplo restaurados.";
                });
              }}
            >
              Restaurar ejemplo
            </button>
          </div>
        </section>
      ) : null}
    </div>
  );
}
