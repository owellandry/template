import { Field } from "@/ui/components/Field";

type Props = {
  /** El Worker pide el token de instalación (secreto SETUP_TOKEN). */
  requiresToken: boolean;
  token: string;
  onToken: (token: string) => void;
  /** Guardado en el servidor (KV) o solo en este navegador. */
  source: "server" | "local";
  /** Aviso del almacén: falta KV o falta SETUP_TOKEN. */
  notice?: string;
  resumed: boolean;
  onDiscardDraft: () => void;
};

export function WelcomeStep({ requiresToken, token, onToken, source, notice, resumed, onDiscardDraft }: Props) {
  return (
    <>
      <div>
        <p className="eyebrow">Instalación</p>
        <h1>Vamos a dejar la tienda lista.</h1>
        <p className="muted">
          Primera puesta en marcha. Te guío paso a paso: marca, envío y cobro, conexión de datos y
          resumen. Al terminar, <code>/setup</code> queda bloqueado.
        </p>
      </div>
      <ol className="setup-list">
        <li>
          <span>01</span> Tu marca y los datos de contacto
        </li>
        <li>
          <span>02</span> Envío, moneda y métodos de pago
        </li>
        <li>
          <span>03</span> Dónde viven los productos y los pedidos
        </li>
        <li>
          <span>04</span> Revisión e instalación
        </li>
      </ol>
      {notice ? <p className="form-error" role="alert">{notice}</p> : null}
      {requiresToken ? (
        <div className="setup-grid">
          <Field label="Token de instalación">
            <input
              type="password"
              autoComplete="off"
              value={token}
              onChange={(event) => onToken(event.target.value)}
            />
          </Field>
          <p className="setup-note">
            Es el secreto <code>SETUP_TOKEN</code> del Worker. Sin él nadie puede reclamar un
            despliegue vacío. No se guarda en el borrador.
          </p>
        </div>
      ) : null}
      {resumed ? (
        <p className="setup-note">
          Hemos recuperado tu borrador de este navegador.{" "}
          <button className="link-btn" type="button" onClick={onDiscardDraft}>
            Empezar de cero
          </button>
        </p>
      ) : null}
      <p className="setup-note">
        {source === "server"
          ? "La instalación se guarda en el servidor (KV del Worker), no en este navegador. No se toca nada de tu proyecto de Supabase hasta que conectes la tienda."
          : "No hay Worker con KV: la instalación se guardará solo en este navegador. Sirve para probar; para publicar, despliega en Cloudflare."}
      </p>
    </>
  );
}
