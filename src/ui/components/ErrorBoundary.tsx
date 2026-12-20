import { Component, type ErrorInfo, type ReactNode } from "react";
import { MotifMark } from "@/ui/components/visuals";

type Props = { children: ReactNode };
type State = { error: Error | null };

// Se queda fuera del router y del contexto de la tienda a propósito: tiene que
// poder pintarse aunque lo que falle sea justo eso.
export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("Error de render:", error, info.componentStack);
  }

  render() {
    if (!this.state.error) return this.props.children;
    return <ErrorScreen error={this.state.error} />;
  }
}

function ErrorScreen({ error }: { error: Error }) {
  return (
    <main className="error-screen" role="alert">
      <div className="error-card">
        <div className="error-mark">
          <MotifMark name="candle" />
        </div>
        <p className="eyebrow">Algo ha fallado</p>
        <h1>Se nos ha apagado la luz</h1>
        <p className="lede">
          Ha pasado algo inesperado y no hemos podido mostrar esta pantalla. Tus datos están a salvo. Prueba a
          recargar y, si sigue igual, vuelve al inicio.
        </p>
        <div className="error-actions">
          <button type="button" className="btn solid" onClick={() => window.location.reload()}>
            Recargar la página
          </button>
          <a className="btn" href="/">
            Volver al inicio
          </a>
        </div>
        {import.meta.env?.DEV && <pre className="error-detail">{error.message}</pre>}
      </div>
    </main>
  );
}
