import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import { App } from "./App";
import { registerServiceWorker } from "./register-sw";
import { applySetup } from "@/application/setup/apply-setup";
import { applyCachedTheme } from "@/application/theme/apply-theme";
import { loadSetup, readSetup } from "@/infrastructure/setup/setup-store";
import { ShopProvider } from "@/application/shop/ShopProvider";
import { ErrorBoundary } from "@/ui/components/ErrorBoundary";
import "@/ui/styles/index.css";

// La instalación vive en el servidor: hay que leerla antes de pintar.
await loadSetup();
const setup = readSetup();
if (setup) applySetup(setup);

applyCachedTheme();
registerServiceWorker();

const root = document.getElementById("root");
if (!root) throw new Error("No está el nodo root.");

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
