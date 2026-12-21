import { expect, test } from "@playwright/test";
import { anadirPieza, CLIENTE, pagarComoInvitado, sinBannerDeCookies } from "./helpers";

test.beforeEach(async ({ page }) => {
  await sinBannerDeCookies(page);
});

test("cuenta de cliente: registro, login y el pedido aparece en /cuenta", async ({ page }) => {
  const correo = "cliente.cuenta@prueba.test";

  await page.goto("/cuenta");
  await expect(page).toHaveURL(/\/cuenta\/entrar/);

  await page.goto("/cuenta/registro");
  const registro = page.locator("main form").first();
  await registro.getByLabel("Nombre").fill("Cliente Cuenta");
  await registro.getByLabel("Correo").fill(correo);
  await registro.getByLabel(/Clave|Contraseña/).fill("clave-segura-1");
  await registro.getByRole("button", { name: /Crear|Registr/ }).click();
  await expect(page).toHaveURL(/\/cuenta$/);
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Cliente Cuenta");

  // Sale, compra como invitado con el mismo correo y vuelve a entrar.
  await page.getByRole("button", { name: "Cerrar sesión" }).click();
  await anadirPieza(page, "jabon-de-oliva");
  const numero = await pagarComoInvitado(page, "Contra entrega", { ...CLIENTE, email: correo });

  await page.goto("/cuenta/entrar");
  const acceso = page.locator("main form").first();
  await acceso.getByLabel("Correo").fill(correo);
  await acceso.getByLabel(/Clave|Contraseña/).fill("clave-segura-1");
  await acceso.getByRole("button", { name: /Entrar/ }).click();
  await expect(page).toHaveURL(/\/cuenta$/);
  await expect(page.getByRole("heading", { level: 2, name: "Mis pedidos" })).toBeVisible();
  await expect(page.getByText(numero)).toBeVisible();
});
