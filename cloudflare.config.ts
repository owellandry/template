import { bindings, defineConfig } from "@cloudflare/config/public";

export default defineConfig((ctx) => ({
  worker: {
    name: "casa-lote",
    compatibilityDate: "2026-12-20",
    entrypoint: "./worker/index.ts",
    assets: {
      notFoundHandling: "single-page-application",
      runWorkerFirst: ["/api/*"],
    },
    env: {
      // Dónde vive la instalación del despliegue (la lee y escribe /api/setup).
      SETUP_KV: bindings.kv(),
      // Secreto: el asistente de /setup lo pide en el primer paso.
      // Se crea con `bunx cf workers secrets update SETUP_TOKEN` (en local, en .dev.vars).
      SETUP_TOKEN: bindings.secret(),
      // Solo con `vite dev` se permite reiniciar la instalación.
      DEV_MODE: bindings.text(ctx.mode === "development" ? "true" : "false"),
    },
  },
}));
