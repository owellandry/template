import { Suspense } from "react";
import { useRoutes } from "react-router-dom";
import { appRoutes } from "./routes";

export function App() {
  const element = useRoutes(appRoutes);
  return <Suspense fallback={<p className="boot">Cargando…</p>}>{element}</Suspense>;
}
