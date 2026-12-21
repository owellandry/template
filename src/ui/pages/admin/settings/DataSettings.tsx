import { useEffect, useState } from "react";
import { Field } from "@/ui/components/Field";
import { useShop } from "@/application/shop/shop-context";
import type { ConnectionReport } from "@/application/ports/connection-tester";
import { dataProblem, type DataSettings as DataValue } from "@/domain/setup/setup-config";
import { testSupabaseConnection } from "@/infrastructure/supabase/connection-test";
import { ActionStatus, useAction } from "./use-action";
import { TokenField, useSetupEditor } from "./use-setup-editor";

const CONFIRM_WORD = "CAMBIAR";

function hostOf(url: string): string {
  try {
    return new URL(url).host;
  } catch {
    return url || "—";
  }
}

/** Dónde viven los datos: ver el estado, probar la conexión y, con confirmación explícita, cambiar de backend. */
export function DataSettings() {
  const { mode, email } = useShop();
  const editor = useSetupEditor();
  const action = useAction();
  const [worker, setWorker] = useState("Comprobando…");
  const [testing, setTesting] = useState(false);
  const [report, setReport] = useState<ConnectionReport | null>(null);
  const [changing, setChanging] = useState(false);
  const [draft, setDraft] = useState<DataValue | null>(null);
  const [confirm, setConfirm] = useState("");

  useEffect(() => {
    let live = true;
    void fetch("/api/health")
      .then(async (response) => {
        if (!response.ok) throw new Error("sin worker");
        const body = (await response.json()) as { ok?: boolean; service?: string };
        if (live) setWorker(body.ok ? `Responde ${body.service ?? "ok"}` : "Respondió, pero no está bien");
      })
      .catch(() => {
        if (live) setWorker("Todavía no responde. En local aparece al usar el plugin de Cloudflare.");
      });
    return () => {
      live = false;
    };
  }, []);

  const data = editor.config?.data;

  async function runTest() {
    if (!data) return;
    setTesting(true);
    setReport(null);
    setReport(await testSupabaseConnection(data.url, data.anonKey));
    setTesting(false);
  }

  function startChange() {
    if (!data) return;
    setDraft({ ...data });
    setConfirm("");
    setChanging(true);
  }

  function applyChange() {
    if (!draft) return;
    const problem = dataProblem(draft);
    if (problem) {
      action.fail(problem);
      return;
    }
    void action.run(async () => {
      await editor.save((current) => ({ ...current, data: draft }), true);
      setChanging(false);
      return "Backend cambiado. Recarga la página; los datos actuales no se han movido al nuevo.";
    });
  }

  return (
    <section className="note-card stack">
      <h2>Datos</h2>
      <div className="stats">
        <article className="stat">
          <span>Datos</span>
          <b>{mode === "demo" ? "Demo" : "Supabase"}</b>
        </article>
        <article className="stat">
          <span>Proyecto</span>
          <b className="small">{data?.mode === "supabase" ? hostOf(data.url) : "Este navegador"}</b>
        </article>
        <article className="stat">
          <span>Sesión</span>
          <b className="small">{email ?? "—"}</b>
        </article>
        <article className="stat">
          <span>Worker</span>
          <b className="small">{worker}</b>
        </article>
      </div>

      {data?.mode === "supabase" ? (
        <div className="stack">
          <div className="hero-actions">
            <button className="btn" type="button" disabled={testing} onClick={() => void runTest()}>
              {testing ? "Probando…" : "Probar conexión"}
            </button>
          </div>
          {report ? (
            <>
              <p className={report.ok ? "setup-note" : "form-error"} role={report.ok ? "status" : "alert"}>{report.message}</p>
              {report.checks.length > 0 ? (
                <ul className="setup-checks">
                  {report.checks.map((check) => (
                    <li key={check.id}>
                      <span>{check.label}</span>
                      <span className={check.ok ? "ok" : "bad"}>{check.ok ? "✓" : "✗"} {check.detail}</span>
                    </li>
                  ))}
                </ul>
              ) : null}
            </>
          ) : null}
        </div>
      ) : (
        <p className="muted">En la demo los datos se guardan solo en este navegador. Para vender de verdad, conecta Supabase.</p>
      )}

      <details>
        <summary>Cómo conectar Supabase y Cloudflare</summary>
        <ol>
          <li>Crea un proyecto en supabase.com y ejecuta <code>supabase/schema.sql</code> en el SQL Editor (se puede repetir sin miedo).</li>
          <li>En Authentication → Users crea tu usuario. Con el asistente de /setup se hace admin solo; a mano: <code>update public.profiles set role = 'super_admin' where id = (select id from auth.users where email = 'tu@correo.com');</code></li>
          <li>La URL del proyecto y la clave anon se guardan en la instalación (aquí abajo puedes cambiarlas). La clave service_role no va en la web.</li>
          <li><code>bun run deploy</code> publica en Cloudflare. El Worker atiende /api/health y /api/setup; los pedidos viven en Supabase.</li>
        </ol>
      </details>

      <h3>Cambiar de backend</h3>
      {!changing ? (
        <>
          <p className="muted">Cambiar la URL, la clave o pasar de demo a Supabase no mueve los datos: se empieza con lo que haya en el destino.</p>
          <div className="hero-actions">
            <button className="btn danger" type="button" onClick={startChange} disabled={!data}>
              Quiero cambiar el backend
            </button>
          </div>
        </>
      ) : draft ? (
        <div className="stack">
          <p className="form-error">Cuidado: esto cambia de dónde lee y escribe la tienda. Los datos actuales no se copian al nuevo destino.</p>
          <label className="check">
            <input type="radio" name="backend" checked={draft.mode === "demo"} onChange={() => setDraft({ ...draft, mode: "demo" })} />
            Demo (este navegador)
          </label>
          <label className="check">
            <input type="radio" name="backend" checked={draft.mode === "supabase"} onChange={() => setDraft({ ...draft, mode: "supabase" })} />
            Supabase
          </label>
          {draft.mode === "supabase" ? (
            <div className="two">
              <Field label="URL del proyecto">
                <input placeholder="https://xxxx.supabase.co" value={draft.url} onChange={(event) => setDraft({ ...draft, url: event.target.value })} />
              </Field>
              <Field label="Clave anon (pública)">
                <input value={draft.anonKey} onChange={(event) => setDraft({ ...draft, anonKey: event.target.value })} />
              </Field>
            </div>
          ) : null}
          <Field label={`Para confirmar escribe ${CONFIRM_WORD}`}>
            <input value={confirm} onChange={(event) => setConfirm(event.target.value)} autoComplete="off" />
          </Field>
          {editor.needsToken ? <TokenField token={editor.token} onChange={editor.setToken} /> : null}
          <div className="hero-actions">
            <button className="btn danger" type="button" disabled={action.pending || confirm.trim() !== CONFIRM_WORD} onClick={applyChange}>
              {action.pending ? "Cambiando…" : "Cambiar backend"}
            </button>
            <button className="btn" type="button" onClick={() => setChanging(false)}>
              Cancelar
            </button>
          </div>
        </div>
      ) : null}
      <ActionStatus error={action.error} message={action.message} />
    </section>
  );
}
