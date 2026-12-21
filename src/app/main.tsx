import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import { App } from "./App";
import { registerServiceWorker } from "./register-sw";
import { applySetup } from "@/application/setup/apply-setup";
import { applyCachedTheme } from "@/application/theme/apply-theme";
import { loadSetup, readSetup } from "@/infrastructure/setup/setup-store";
import { SetupUnavailableError } from "@/infrastructure/setup/remote-setup-repository";
import { SetupUnavailable } from "@/ui/pages/SetupUnavailable";
import { ShopProvider } from "@/application/shop/ShopProvider";
import { ErrorBoundary } from "@/ui/components/ErrorBoundary";
import "@/ui/styles/index.css";

const root = document.getElementById("root");
if (!root) throw new Error("No está el nodo root.");

// La instalación vive en el servidor: hay que leerla antes de pintar.
let unavailable: SetupUnavailableError | null = null;
try {
  await loadSetup();
} catch (error) {
  if (!(error instanceof SetupUnavailableError)) throw error;
  unavailable = error;
}

if (unavailable) {
  createRoot(root).render(
    <StrictMode>
      <SetupUnavailable message={unavailable.message} />
    </StrictMode>,
  );
} else {
  const setup = readSetup();
  if (setup) applySetup(setup);
  applyCachedTheme();
  registerServiceWorker();
  renderApp(root);
}

function renderApp(root: HTMLElement) {
  createRoot(root).render(
    <StrictMode>
      <ErrorBoundary>
        <BrowserRouter>
          <ShopProvider>
            <App />
          </ShopProvider>
        </BrowserRouter>
      </ErrorBoundary>
    </StrictMode>,
  );
}
