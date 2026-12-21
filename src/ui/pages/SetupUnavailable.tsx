/** Se muestra cuando el Worker existe pero no pudo darnos la instalación (429 o 5xx tras reintentar). */
export function SetupUnavailable({ message }: { message: string }) {
  return (
    <main className="error-screen" role="alert">
      <div className="error-card">
        <p className="eyebrow">Servidor ocupado</p>
        <h1>La tienda no ha podido cargar.</h1>
        <p className="lede">{message}</p>
        <div className="error-actions">
          <button type="button" className="btn solid" onClick={() => window.location.reload()}>
            Volver a probar
          </button>
        </div>
      </div>
    </main>
  );
}
