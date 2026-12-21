import { copyFileSync, existsSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";

export const E2E_PORT = 5188;
export const E2E_TOKEN = "e2e-token";
/** IBAN de ejemplo válido (dígitos de control correctos). */
export const E2E_IBAN = "ES91 2100 0418 4502 0005 1332";

const root = process.cwd();
const devVars = join(root, ".dev.vars");
const backup = join(root, ".dev.vars.e2e-backup");
const contents = `SETUP_TOKEN=${E2E_TOKEN}\n`;

/**
 * Escribe el .dev.vars de prueba (el servidor lo lee al arrancar, antes de globalSetup).
 * Si el desarrollador ya tenía uno propio, se guarda aparte y se restaura al terminar.
 */
export function prepareDevVars() {
  if (existsSync(devVars)) {
    if (readFileSync(devVars, "utf8") === contents) return;
    if (!existsSync(backup)) copyFileSync(devVars, backup);
  }
  writeFileSync(devVars, contents);
}

export function restoreDevVars() {
  if (existsSync(backup)) renameSync(backup, devVars);
  else rmSync(devVars, { force: true });
}
