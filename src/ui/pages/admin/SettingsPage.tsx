import { useEffect, useState } from "react";
import { brand } from "@/domain/shared/brand";
import { useShop } from "@/application/shop/shop-context";
import { useTitle } from "@/ui/hooks/use-title";
import { ShippingSettings } from "./ShippingSettings";

export function SettingsPage() {
  useTitle("Ajustes");
  const { mode, email, resetDemo } = useShop();
  const [worker, setWorker] = useState("Comprobando…");
  const [message, setMessage] = useState("");

  useEffect(() => {
    let live = true;
    void fetch("/api/health")
      .then(async (response) => {
        if (!response.ok) throw new Error("sin worker");
        const body = (await response.json()) as { ok?: boolean; service?: string };
        if (!live) return;
        setWorker(body.ok ? `Responde ${body.service ?? "ok"}` : "Respondió, pero no está bien");
      })
      .catch(() => {
        if (live) setWorker("Todavía no responde. En local aparece al usar el plugin de Cloudflare.");
      });
    return () => {
      live = false;
    };
  }, []);

  return (
    <div className="page guide">
      <p className="eyebrow">Ajustes</p>
      <h1>Cómo se conecta</h1>
      <div className="stats">
        <article className="stat">
          <span>Datos</span>
          <b>{mode === "demo" ? "Demo" : "Supabase"}</b>
        </article>
        <article className="stat">
          <span>Sesión</span>
          <b className="small">{email ?? "—"}</b>
        </article>
        <article className="stat">
          <span>Worker</span>
          <b className="small">{worker}</b>
        </article>
        <article className="stat">
          <span>Cobro</span>
          <b className="small">Manual</b>
        </article>
      </div>

      <section className="note-card">
        <h2>1. Supabase</h2>
        <ol>
          <li>Crea un proyecto en supabase.com.</li>
          <li>Abre el SQL Editor y ejecuta el archivo supabase/schema.sql.</li>
          <li>En Authentication → Users, crea tu usuario. Para probar, puedes desactivar Confirm email.</li>
          <li>
            Hazlo admin con:{" "}
            <code>update public.profiles set role = 'admin' where id = (select id from auth.users where email = 'tu@correo.com');</code>
          </li>
          <li>Copia la URL del proyecto y la clave anon en un archivo .env, a partir de .env.example.</li>
          <li>Reinicia <code>bun run dev</code>. La clave service_role no va en la web.</li>
        </ol>
      </section>

      <section className="note-card">
        <h2>2. Cloudflare</h2>
        <ol>
          <li>
            <code>bunx wrangler login</code>
          </li>
          <li>Las variables VITE_ tienen que existir al hacer el build, porque Vite las mete en el JavaScript.</li>
          <li>
            <code>bun run deploy</code>
          </li>
          <li>En el panel de Cloudflare, si construyes allí, pon las mismas variables como variables de build.</li>
        </ol>
        <p className="muted">El worker atiende /api/health y /api/setup (la instalación vive en su KV, protegida con SETUP_TOKEN). La tienda y el panel son la página estática. Los pedidos viven en Supabase.</p>
      </section>

      <section className="note-card">
        <h2>3. El dinero</h2>
        <p>
          Titular: {brand.bankHolder}
          <br />
          IBAN: {brand.bankIban}
          <br />
          Correo: {brand.supportEmail}
        </p>
        <p className="muted">Se configura en la instalación (/setup). Con transferencia o contra entrega el pedido queda en «nuevo» hasta que marcas el pago. El pago con tarjeta (Stripe) lo marca solo el webhook del Worker.</p>
      </section>

      <ShippingSettings />

      {mode === "demo" ? (
        <section className="note-card">
          <h2>Demo de este navegador</h2>
          <p>Puedes vaciar los cambios y volver a los pedidos de ejemplo.</p>
          <button
            className="btn"
            type="button"
            onClick={() => {
              void resetDemo().then(() => setMessage("Datos de ejemplo restaurados."));
            }}
          >
            Restaurar ejemplo
          </button>
          {message ? <p>{message}</p> : null}
        </section>
      ) : null}
    </div>
  );
}
