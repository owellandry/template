import { Suspense } from "react";
import { useRoutes } from "react-router-dom";
import { SetupGuard } from "@/ui/guards/SetupGuard";
import { appRoutes } from "./routes";

export function App() {
  const element = useRoutes(appRoutes);
  return (
    <Suspense fallback={<p className="boot">Cargando…</p>}>
      <SetupGuard>{element}</SetupGuard>
    </Suspense>
  );
}
