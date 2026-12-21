import { defineConfig, devices } from "@playwright/test";
import { E2E_PORT, prepareDevVars } from "./e2e/env";

prepareDevVars();

/**
 * E2E con Chromium. Levanta `bun run dev` (Vite + Worker local con KV simulado) en un
 * puerto fijo, con un .dev.vars de prueba que crea e2e/global-setup.ts.
 * Cada ejecución arranca con la instalación reiniciada (POST /api/setup/reset).
 */
export default defineConfig({
  testDir: "./e2e",
  globalSetup: "./e2e/global-setup.ts",
  globalTeardown: "./e2e/global-teardown.ts",
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  timeout: 45_000,
  expect: { timeout: 10_000 },
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : [["list"]],
  use: {
    baseURL: `http://localhost:${E2E_PORT}`,
    locale: "es-ES",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [
    // La instalación va primero: el resto de especificaciones necesitan la tienda instalada.
    { name: "instalacion", testMatch: /instalacion\.spec\.ts/, use: { ...devices["Desktop Chrome"] } },
    {
      name: "chromium",
      testIgnore: /instalacion\.spec\.ts/,
      dependencies: ["instalacion"],
      use: { ...devices["Desktop Chrome"] },
    },
  ],
  webServer: {
    command: `bun run dev -- --port ${E2E_PORT} --strictPort`,
    url: `http://localhost:${E2E_PORT}/api/setup`,
    reuseExistingServer: false,
    timeout: 120_000,
    stdout: "ignore",
    stderr: "pipe",
  },
});
