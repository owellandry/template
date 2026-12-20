import type { ReactNode } from "react";
import { Navigate, useLocation } from "react-router-dom";
import { isInstalled } from "@/infrastructure/setup/setup-store";

/**
 * Prioridad máxima: si no hay instalación, cualquier ruta manda a /setup.
 * /setup queda fuera del guard para poder completar (o revisar) la instalación.
 */
export function SetupGuard({ children }: { children: ReactNode }) {
  const location = useLocation();
  const onSetup = location.pathname.startsWith("/setup");
  if (!isInstalled() && !onSetup) return <Navigate to="/setup" replace />;
  return <>{children}</>;
}
