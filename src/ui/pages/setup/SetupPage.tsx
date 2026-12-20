import { useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import {
  brandProblem,
  dataProblem,
  defaultSetupConfig,
  type SetupConfig,
} from "@/domain/setup/setup-config";
import { brand } from "@/domain/shared/brand";
import { clearSetup, isInstalled, readSetup, writeSetup } from "@/infrastructure/setup/setup-store";
import { BrandStep } from "./steps/BrandStep";
import { DataStep } from "./steps/DataStep";
import { ReviewStep } from "./steps/ReviewStep";
import { WelcomeStep } from "./steps/WelcomeStep";

const STEPS = ["welcome", "brand", "data", "review"] as const;
type StepId = (typeof STEPS)[number];

export function SetupPage() {
  const [installed, setInstalled] = useState(() => isInstalled());
  const [config, setConfig] = useState<SetupConfig>(() => readSetup() ?? defaultSetupConfig());
  const [index, setIndex] = useState(0);
  const [error, setError] = useState("");
  const step: StepId = STEPS[index];

  if (installed) {
    return (
      <SetupFrame progress={100} label="Instalación">
        <div>
          <p className="eyebrow">/setup deshabilitado</p>
          <h1>La tienda ya está instalada.</h1>
          <p className="muted">
            Este navegador ya tiene una configuración guardada. La instalación guiada solo se puede
            repetir reiniciándola en desarrollo.
          </p>
        </div>
        <dl className="setup-summary">
          <div className="setup-summary-row">
            <span>Tienda</span>
            <span>{config.brand.name}</span>
          </div>
          <div className="setup-summary-row">
            <span>Datos</span>
            <span>{config.data.mode === "demo" ? "Demo (este navegador)" : config.data.url}</span>
          </div>
          <div className="setup-summary-row">
            <span>Instalada</span>
            <span>{config.completedAt ? new Date(config.completedAt).toLocaleString("es-ES") : "—"}</span>
          </div>
        </dl>
        <div className="setup-actions">
          {import.meta.env.DEV ? (
            <button
              className="btn danger"
              type="button"
              onClick={() => {
                clearSetup();
                setInstalled(false);
                window.location.reload();
              }}
            >
              Reiniciar instalación (dev)
            </button>
          ) : null}
          <Link className="btn solid" to="/">
            Ir a la tienda
          </Link>
        </div>
      </SetupFrame>
    );
  }

  function next() {
    const problem =
      step === "brand" ? brandProblem(config.brand) : step === "data" ? dataProblem(config.data) : null;
    if (problem) {
      setError(problem);
      return;
    }
    setError("");
    setIndex((current) => Math.min(current + 1, STEPS.length - 1));
  }

  function back() {
    setError("");
    setIndex((current) => Math.max(0, current - 1));
  }

  function install() {
    const brandError = brandProblem(config.brand);
    if (brandError) {
      setError(brandError);
      setIndex(1);
      return;
    }
    const dataError = dataProblem(config.data);
    if (dataError) {
      setError(dataError);
      setIndex(2);
      return;
    }
    writeSetup({ ...config, completedAt: new Date().toISOString() });
    window.location.assign("/");
  }

  return (
    <SetupFrame progress={((index + 1) / STEPS.length) * 100} label={`Paso ${index + 1} de ${STEPS.length}`}>
      {step === "welcome" ? <WelcomeStep /> : null}
      {step === "brand" ? (
        <BrandStep value={config.brand} onChange={(next) => setConfig({ ...config, brand: next })} />
      ) : null}
      {step === "data" ? (
        <DataStep value={config.data} onChange={(next) => setConfig({ ...config, data: next })} />
      ) : null}
      {step === "review" ? <ReviewStep config={config} /> : null}
      {error ? <p className="form-error">{error}</p> : null}
      <div className="setup-actions">
        {index > 0 ? (
          <button className="btn" type="button" onClick={back}>
            Anterior
          </button>
        ) : null}
        {index < STEPS.length - 1 ? (
          <button className="btn solid" type="button" onClick={next}>
            Siguiente
          </button>
        ) : (
          <button className="btn solid" type="button" onClick={install}>
            Instalar tienda
          </button>
        )}
      </div>
    </SetupFrame>
  );
}

function SetupFrame({
  progress,
  label,
  children,
}: {
  progress: number;
  label: string;
  children: ReactNode;
}) {
  return (
    <div className="setup">
      <header className="setup-head">
        <Link className="brand" to="/">
          {brand.name}
        </Link>
        <span className="setup-step-label">{label}</span>
      </header>
      <main className="setup-card">
        <div className="setup-progress" aria-hidden="true">
          <span style={{ width: `${progress}%` }} />
        </div>
        {children}
      </main>
    </div>
  );
}
