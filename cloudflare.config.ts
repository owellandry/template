import { defineConfig } from "@cloudflare/config/public";

export default defineConfig({
  worker: {
    name: "casa-lote",
    compatibilityDate: "2026-12-20",
    entrypoint: "./worker/index.ts",
    assets: {
      notFoundHandling: "single-page-application",
      runWorkerFirst: ["/api/*"],
    },
  },
});
