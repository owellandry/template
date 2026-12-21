import { expect, test } from "@playwright/test";
import { CLIENTE, pagarComoInvitado, sinBannerDeCookies } from "./helpers";

test.beforeEach(async ({ page }) => {
  await sinBannerDeCookies(page);
});

test.describe("Compra como invitado", () => {
  test("catálogo con búsqueda y filtro", async ({ page }) => {
    await page.goto("/catalogo");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(page.getByRole("link", { name: /Taza de esmalte verde/ }).first()).toBeVisible();

    await page.getByRole("searchbox", { name: /Buscar/i }).fill("manta");
    await expect(page.getByRole("link", { name: /Manta de lana/ }).first()).toBeVisible();
    await expect(page.getByRole("link", { name: /Taza de esmalte verde/ })).toHaveCount(0);

    await page.getByRole("searchbox", { name: /Buscar/i }).fill("");
    await page.getByRole("button", { name: "Joyería" }).click();
    await expect(page.getByRole("button", { name: "Joyería" })).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByRole("link", { name: /Pendientes de latón/ }).first()).toBeVisible();
    await expect(page.getByRole("link", { name: /Manta de lana/ })).toHaveCount(0);
  });

  test("ficha con variante, cesta, cupón, pago contra entrega y seguimiento", async ({ page }) => {
    await page.goto("/producto/pendientes-de-laton");
    // Sin elegir variante no se puede añadir.
    await expect(page.getByRole("button", { name: "Elige una opción" })).toBeDisabled();
    await page.getByRole("button", { name: /Grande/ }).click();
    await page.getByRole("button", { name: "Añadir a la cesta" }).click();
    await expect(page.getByText("Añadido a la cesta")).toBeVisible();

    await page.goto("/cesta");
    await expect(page.locator(".cart-list").getByText("Pendientes de latón", { exact: true })).toBeVisible();

    await page.getByLabel("Código de cupón").fill("BIENVENIDA10");
    await page.getByRole("button", { name: "Aplicar" }).click();
    await expect(page.getByText(/Cupón BIENVENIDA10/)).toBeVisible();

    await page.getByRole("link", { name: "Continuar al pago" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Dónde lo mandamos" })).toBeVisible();
    await expect(page.getByText(/Cupón BIENVENIDA10/)).toBeVisible();

    const numero = await pagarComoInvitado(page, "Contra entrega");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(numero);
    await expect(page.getByText("Contra entrega").first()).toBeVisible();

    await page.goto("/seguimiento");
    await page.getByLabel("Número de pedido").fill(numero);
    await page.getByLabel("Correo que pusiste al comprar").fill(CLIENTE.email);
    await page.getByRole("button", { name: "Buscar" }).click();
    await expect(page.getByRole("heading", { level: 2, name: numero })).toBeVisible();
    await expect(page.getByText(/Pendientes de latón/)).toBeVisible();

    // Con otro correo no se encuentra.
    await page.getByLabel("Correo que pusiste al comprar").fill("otra@persona.test");
    await page.getByRole("button", { name: "Buscar" }).click();
    await expect(page.getByRole("alert")).toContainText("No encuentro un pedido");
  });
});

test.describe("Stock", () => {
  test("no se puede comprar más que el stock disponible", async ({ page }) => {
    // El cuaderno de lino tiene 3 unidades.
    await page.goto("/producto/cuaderno-de-lino");
    const mas = page.getByRole("button", { name: "Añadir una unidad" });
    await mas.click();
    await mas.click();
    await expect(mas).toBeDisabled();
    await page.getByRole("button", { name: "Añadir a la cesta" }).click();

    await page.goto("/cesta");
    const masEnCesta = page.getByRole("button", { name: /Añadir una unidad de Cuaderno/ });
    await expect(masEnCesta).toBeDisabled();
    await expect(page.getByText(/Cuaderno de lino: cantidad 3/)).toBeAttached();
  });

  test("la variante con 2 unidades no pasa de 2", async ({ page }) => {
    await page.goto("/producto/pendientes-de-laton");
    await page.getByRole("button", { name: /Grande/ }).click();
    const mas = page.getByRole("button", { name: "Añadir una unidad" });
    await mas.click();
    await expect(mas).toBeDisabled();
  });
});
