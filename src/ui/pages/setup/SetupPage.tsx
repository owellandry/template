import { useEffect, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import {
  brandProblem,
  dataProblem,
  defaultSetupConfig,
  normalizeSetup,
  paymentsProblem,
  shopProblem,
  type SetupConfig,
} from "@/domain/setup/setup-config";
import { formatMoney } from "@/domain/shared/money";
import { brand } from "@/domain/shared/brand";
import {
  installSetup,
  isInstalled,
  readSetup,
  resetSetup,
  setupStatus,
  verifySetupToken,
} from "@/infrastructure/setup/setup-store";
import { clearDraft, readDraft, writeDraft } from "@/infrastructure/setup/setup-draft";
import { createProvisionClient, provisionSupabase } from "@/infrastructure/supabase/supabase-provisioner";
import { AdminStep, adminProblem, type AdminDraft } from "./steps/AdminStep";
import { BrandStep } from "./steps/BrandStep";
import { DataStep } from "./steps/DataStep";
import { PaymentStep } from "./steps/PaymentStep";
import { ReviewStep } from "./steps/ReviewStep";
import { WelcomeStep } from "./steps/WelcomeStep";

type StepId = "welcome" | "brand" | "payment" | "data" | "admin" | "review";

function stepsFor(config: SetupConfig): StepId[] {
  return config.data.mode === "supabase"
    ? ["welcome", "brand", "payment", "data", "admin", "review"]
    : ["welcome", "brand", "payment", "data", "review"];
}

function messageOf(caught: unknown, fallback: string): string {
  return caught instanceof Error ? caught.message : fallback;
}

export function SetupPage() {
  const status = setupStatus();
  const source = status?.source ?? "local";
  const requiresToken = status?.requiresToken ?? false;
  const [installed, setInstalled] = useState(() => isInstalled());
  const [initial] = useState(() => {
    const draft = installed ? null : readDraft();
    return { draft, config: draft?.config ?? readSetup() ?? defaultSetupConfig() };
  });
  const [config, setConfig] = useState<SetupConfig>(initial.config);
  const [index, setIndex] = useState(initial.draft?.step ?? 0);
  const [resumed, setResumed] = useState(initial.draft !== null);
  const [token, setToken] = useState("");
  const [admin, setAdmin] = useState<AdminDraft>({ skip: false, email: "", password: "", repeat: "" });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const steps = stepsFor(config);
  const safeIndex = Math.min(index, steps.length - 1);
  const step: StepId = steps[safeIndex] ?? "welcome";

  // Borrador: el progreso se guarda en este navegador, sin token ni claves.
  useEffect(() => {
    if (installed) return;
    writeDraft({ step: safeIndex, config });
  }, [config, safeIndex, installed]);

  if (installed) {
    const saved = readSetup() ?? config;
    return (
      <SetupFrame progress={100} label="Instalación">
        <div>
          <p className="eyebrow">/setup deshabilitado</p>
          <h1>La tienda ya está instalada.</h1>
          <p className="muted">
            {source === "server"
              ? "Este despliegue ya tiene una configuración guardada en el servidor. La instalación guiada no se puede repetir desde la web: el Worker rechaza cualquier intento."
              : "Este navegador ya tiene una configuración guardada. La instalación guiada solo se puede repetir reiniciándola en desarrollo."}
          </p>
        </div>
        <dl className="setup-summary">
          <div className="setup-summary-row">
            <span>Tienda</span>
            <span>{saved.brand.name}</span>
          </div>
          <div className="setup-summary-row">
            <span>Envío</span>
            <span>
              {formatMoney(saved.shop.shippingCents, saved.shop.currency)}, gratis desde{" "}
              {formatMoney(saved.shop.freeShippingFromCents, saved.shop.currency)}
            </span>
          </div>
          <div className="setup-summary-row">
            <span>Datos</span>
            <span>{saved.data.mode === "demo" ? "Demo (este navegador)" : saved.data.url}</span>
          </div>
          <div className="setup-summary-row">
            <span>Instalada</span>
            <span>{saved.completedAt ? new Date(saved.completedAt).toLocaleString("es-ES") : "—"}</span>
          </div>
        </dl>
        {error ? <p className="form-error" role="alert">{error}</p> : null}
        <div className="setup-actions">
          {import.meta.env.DEV ? (
            <button
              className="btn danger"
              type="button"
              onClick={() => {
                void resetSetup()
                  .then(() => {
                    setInstalled(false);
                    window.location.reload();
                  })
                  .catch((caught: unknown) => setError(messageOf(caught, "No pude reiniciar la instalación.")));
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

  function problemFor(id: StepId): string | null {
    switch (id) {
      case "brand":
        return brandProblem(config.brand);
      case "payment":
        return shopProblem(config.shop) ?? paymentsProblem(config.payments, config.brand);
      case "data":
        return dataProblem(config.data);
      case "admin":
        return adminProblem(admin);
      default:
        return null;
    }
  }

  async function next() {
    setError("");
    if (step === "welcome") {
      if (status && !status.ready && source === "server") {
        setError(status.message ?? "El servidor todavía no está listo para instalar.");
        return;
      }
      if (requiresToken) {
        if (!token.trim()) {
          setError("Escribe el token de instalación.");
          return;
        }
        setBusy(true);
        try {
          await verifySetupToken(token);
        } catch (caught) {
          setError(messageOf(caught, "No pude comprobar el token."));
          setBusy(false);
          return;
        }
        setBusy(false);
      }
    }
    const problem = problemFor(step);
    if (problem) {
      setError(problem);
      return;
    }
    setIndex(Math.min(safeIndex + 1, steps.length - 1));
  }

  function back() {
    setError("");
    setIndex(Math.max(0, safeIndex - 1));
  }

  function discardDraft() {
    clearDraft();
    setConfig(defaultSetupConfig());
    setIndex(0);
    setResumed(false);
  }

  async function install() {
    for (const id of steps) {
      const problem = problemFor(id);
      if (problem) {
        setError(problem);
        setIndex(steps.indexOf(id));
        return;
      }
    }
    setError("");
    setBusy(true);
    try {
      const prepared = normalizeSetup(config);
      if (prepared.data.mode === "supabase") {
        const client = await createProvisionClient(prepared.data.url, prepared.data.anonKey);
        await provisionSupabase(
          prepared,
          admin.skip ? null : { email: admin.email, password: admin.password },
          client,
        );
      }
      await installSetup(prepared, token);
      window.location.assign("/");
    } catch (caught) {
      setError(messageOf(caught, "No pude completar la instalación."));
      setBusy(false);
    }
  }

  return (
    <SetupFrame progress={((safeIndex + 1) / steps.length) * 100} label={`Paso ${safeIndex + 1} de ${steps.length}`}>
      {step === "welcome" ? (
        <WelcomeStep
          requiresToken={requiresToken}
          token={token}
          onToken={setToken}
          source={source}
          notice={status && !status.ready ? status.message : undefined}
          resumed={resumed}
          onDiscardDraft={discardDraft}
        />
      ) : null}
      {step === "brand" ? (
        <BrandStep value={config.brand} onChange={(next) => setConfig({ ...config, brand: next })} />
      ) : null}
      {step === "payment" ? (
        <PaymentStep
          value={{ shop: config.shop, payments: config.payments, brand: config.brand }}
          onChange={(next) => setConfig({ ...config, ...next })}
        />
      ) : null}
      {step === "data" ? (
        <DataStep value={config.data} onChange={(next) => setConfig({ ...config, data: next })} />
      ) : null}
      {step === "admin" ? <AdminStep value={admin} onChange={setAdmin} /> : null}
      {step === "review" ? (
        <ReviewStep config={config} source={source} adminEmail={admin.skip ? null : admin.email.trim() || null} />
      ) : null}
      {error ? <p className="form-error" role="alert">{error}</p> : null}
      <div className="setup-actions">
        {safeIndex > 0 ? (
          <button className="btn" type="button" disabled={busy} onClick={back}>
            Anterior
          </button>
        ) : null}
        {safeIndex < steps.length - 1 ? (
          <button className="btn solid" type="button" disabled={busy} onClick={() => void next()}>
            {busy ? "Comprobando…" : "Siguiente"}
          </button>
        ) : (
          <button className="btn solid" type="button" disabled={busy} onClick={() => void install()}>
            {busy ? "Instalando…" : "Instalar tienda"}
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
      <main className="setup-card" id="contenido" tabIndex={-1}>
        <div className="setup-progress" aria-hidden="true">
          <span style={{ width: `${progress}%` }} />
        </div>
        {children}
      </main>
    </div>
  );
}
