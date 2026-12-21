import { E2E_PORT } from "./env";

/** Reinicia la instalación del Worker local (solo funciona en dev) antes de cada ejecución. */
export default async function globalSetup() {
  const base = `http://localhost:${E2E_PORT}`;
  const response = await fetch(`${base}/api/setup/reset`, { method: "POST" });
  if (!response.ok) throw new Error(`No pude reiniciar la instalación: ${response.status}`);
}
