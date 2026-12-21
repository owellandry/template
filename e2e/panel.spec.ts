import { expect, test } from "@playwright/test";
import { anadirPieza, entrarAlPanel, pagarComoInvitado, sinBannerDeCookies } from "./helpers";

test.beforeEach(async ({ page }) => {
  await sinBannerDeCookies(page);
});

test("el panel exige sesión", async ({ page }) => {
  await page.goto("/admin/pedidos");
  await expect(page).toHaveURL(/\/admin\/entrar/);
});

test("panel: pedido nuevo, cambio de estado, factura, informes y paleta de comandos", async ({ page }) => {
  await anadirPieza(page, "taza-de-esmalte-verde", 2);
  const numero = await pagarComoInvitado(page, "Transferencia");

  await entrarAlPanel(page);

  await page.getByRole("navigation", { name: "Secciones del panel" }).getByRole("link", { name: "Pedidos" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Lo que ha entrado" })).toBeVisible();
  await page.getByRole("link", { name: numero }).click();
  await expect(page.getByRole("heading", { level: 1, name: numero })).toBeVisible();

  // Cambio de estado: queda en el historial.
  await page.getByRole("button", { name: "Marcar pagado" }).click();
  const historial = page.locator("ol.history");
  await expect(historial).toContainText("antes: Nuevo");
  await expect(page.locator("ol.timeline li.on")).toContainText("Pagado");

  // Factura.
  await page.getByRole("link", { name: "Factura" }).click();
  await page.getByRole("button", { name: "Emitir factura" }).click();
  await expect(page.getByRole("heading", { level: 1, name: /^Factura [A-Z0-9-]+/ })).not.toContainText("borrador");

  // Informes.
  await page.goto("/admin/informes");
  await expect(page.getByRole("heading", { level: 1, name: "Informes" })).toBeVisible();
  await expect(page.getByRole("heading", { level: 2, name: "Por mes" })).toBeVisible();

  // Paleta de comandos con Ctrl+K.
  await page.keyboard.press("Control+k");
  const paleta = page.getByRole("dialog", { name: "Paleta de comandos" });
  await expect(paleta).toBeVisible();
  await paleta.getByRole("combobox").fill(numero);
  await expect(paleta.getByRole("option").first()).toContainText(numero);
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { level: 1, name: numero })).toBeVisible();
  await page.keyboard.press("Control+k");
  await page.keyboard.press("Escape");
  await expect(paleta).toBeHidden();
});
