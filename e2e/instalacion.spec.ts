import { expect, test } from "@playwright/test";
import { E2E_IBAN, E2E_TOKEN } from "./env";
import { sinViolacionesGraves } from "./helpers";

test.describe("Instalación", () => {
  test("rechaza un token incorrecto", async ({ page }) => {
    await page.goto("/setup");
    await expect(page.getByRole("heading", { level: 1 })).toContainText("Vamos a dejar la tienda lista");
    await page.getByLabel("Token de instalación").fill("token-equivocado");
    await page.getByRole("button", { name: "Siguiente" }).click();
    await expect(page.getByRole("alert")).toContainText(/token/i);
    await expect(page.getByRole("heading", { level: 1 })).toContainText("Vamos a dejar la tienda lista");
  });

  test("recorrido completo en modo demo, y después queda cerrada", async ({ page, request }, testInfo) => {
    await page.goto("/setup");
    await sinViolacionesGraves(page, testInfo, "setup: bienvenida");
    await page.getByLabel("Token de instalación").fill(E2E_TOKEN);
    await page.getByRole("button", { name: "Siguiente" }).click();

    await expect(page.getByRole("heading", { level: 1 })).toContainText("¿Cómo se llama la tienda?");
    await sinViolacionesGraves(page, testInfo, "setup: marca");
    await page.getByLabel("Nombre de la tienda").fill("Tienda E2E");
    await page.getByLabel("Correo de soporte").fill("soporte@tienda-e2e.test");
    await page.getByRole("button", { name: "Siguiente" }).click();

    await expect(page.getByRole("heading", { level: 1 })).toContainText("Cuánto cuesta");
    await sinViolacionesGraves(page, testInfo, "setup: envío y pagos");
    await page.getByLabel("Titular de la cuenta").fill("Tienda E2E SL");
    await page.getByLabel("IBAN para transferencias").fill(E2E_IBAN);
    await page.getByRole("button", { name: "Siguiente" }).click();

    await expect(page.getByRole("heading", { level: 1 })).toContainText("Dónde vive la tienda");
    await sinViolacionesGraves(page, testInfo, "setup: datos");
    await page.getByRole("button", { name: /Demo/ }).click();
    await page.getByRole("button", { name: "Siguiente" }).click();

    await expect(page.getByRole("heading", { level: 1 })).toContainText("Todo listo para instalar");
    await sinViolacionesGraves(page, testInfo, "setup: resumen");
    await page.getByRole("button", { name: "Instalar tienda" }).click();

    await page.waitForURL("**/");
    await expect(page.getByRole("link", { name: /Tienda E2E/ }).first()).toBeVisible();

    await page.goto("/setup");
    await expect(page.getByRole("heading", { level: 1 })).toContainText("La tienda ya está instalada");
    await sinViolacionesGraves(page, testInfo, "setup: ya instalada");

    const again = await request.post("/api/setup", { data: { token: E2E_TOKEN, config: {} } });
    expect(again.status()).toBe(409);
  });

  // Vite (dev) optimiza dependencias al descubrirlas y recarga el Worker; si eso pasara a mitad de otra
  // prueba, /api/setup fallaría un instante y la app caería al modo local. Se recorren las rutas ya aquí.
  test("precarga las rutas para estabilizar el servidor de desarrollo", async ({ page }) => {
    test.setTimeout(120_000);
    await page.addInitScript(() => window.localStorage.setItem("casa-lote-consent", "{}"));
    const rutas = [
      "/", "/catalogo", "/producto/taza-de-esmalte-verde", "/cesta", "/pago", "/seguimiento", "/legal/terminos",
      "/cuenta/entrar", "/cuenta/registro", "/admin/entrar",
    ];
    for (const ruta of rutas) {
      await page.goto(ruta);
      await page.waitForLoadState("networkidle");
    }
    await page.goto("/admin/entrar");
    await page.getByLabel("Correo").fill("calentar@prueba.test");
    await page.getByLabel("Clave").fill("lote");
    await page.getByRole("button", { name: "Entrar" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Qué hay que hacer" })).toBeVisible();
    for (const ruta of ["/admin/pedidos", "/admin/productos", "/admin/proveedores", "/admin/cupones", "/admin/informes", "/admin/ajustes", "/admin/clientes", "/admin/equipo", "/admin/auditoria"]) {
      await page.goto(ruta);
      await page.waitForLoadState("networkidle");
    }
    await page.goto("/");
    await page.waitForLoadState("networkidle");
  });
});
