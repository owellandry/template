export function WelcomeStep() {
  return (
    <>
      <div>
        <p className="eyebrow">Instalación</p>
        <h1>Vamos a dejar la tienda lista.</h1>
        <p className="muted">
          Primera puesta en marcha. Te guío paso a paso: marca, conexión de datos y resumen. Al
          terminar, <code>/setup</code> queda bloqueado.
        </p>
      </div>
      <ol className="setup-list">
        <li>
          <span>01</span> Tu marca y los datos de cobro
        </li>
        <li>
          <span>02</span> Dónde viven los productos y los pedidos
        </li>
        <li>
          <span>03</span> Revisión e instalación
        </li>
      </ol>
      <p className="setup-note">
        Todo lo que configures aquí se guarda en este navegador. No se toca nada de tu proyecto de
        Supabase hasta que conectes la tienda.
      </p>
    </>
  );
}
