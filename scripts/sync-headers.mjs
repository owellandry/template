// Regenera la parte de seguridad de public/_headers a partir de worker/security.ts.
// Uso: node --import tsx scripts/sync-headers.mjs
import { readFileSync, writeFileSync } from "node:fs";
import { securityHeaders } from "../worker/security.ts";

const file = new URL("../public/_headers", import.meta.url);
const original = readFileSync(file, "utf8");
const rest = original.slice(original.indexOf("/assets/*"));
const lines = Object.entries(securityHeaders("document")).map(([name, value]) => `  ${name}: ${value}`);
const header =
  "# Cabeceras de los archivos estáticos (no pasan por el Worker).\n" +
  "# Generado con `node --import tsx scripts/sync-headers.mjs` a partir de worker/security.ts:\n" +
  "# hay un test que comprueba que no se desincronizan.\n/*\n";
writeFileSync(file, `${header}${lines.join("\n")}\n\n${rest}`);
