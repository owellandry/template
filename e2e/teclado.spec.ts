import { expect, test, type Page } from "@playwright/test";
import { sinBannerDeCookies } from "./helpers";

/** Pulsa Tab hasta que el foco cae en un elemento que cumple `coincide` (máx. `max` pulsaciones). */
async function tabHasta(page: Page, coincide: string, max = 80) {
  for (let i = 0; i < max; i += 1) {
    await page.keyboard.press("Tab");
    const hecho = await page.evaluate((selector) => document.activeElement?.matches(selector) ?? false, coincide);
    if (hecho) return;
  }
  throw new Error(`El foco no llegó a ${coincide} con solo Tab`);
}

async function tabHastaNombre(page: Page, nombre: RegExp, max = 80) {
  for (let i = 0; i < max; i += 1) {
    await page.keyboard.press("Tab");
    const texto = await page.evaluate(() => {
      const el = document.activeElement as HTMLElement | null;
      if (!el) return "";
      return (el.getAttribute("aria-label") ?? el.textContent ?? "").trim();
    });
    if (nombre.test(texto)) return;
  }
  throw new Error(`El foco no llegó a «${nombre}» con solo Tab`);
}

test("flujo de compra solo con teclado", async ({ page }) => {
  await sinBannerDeCookies(page);
  await page.goto("/producto/taza-de-esmalte-verde");

  // El enlace de salto lleva al contenido.
  await page.keyboard.press("Tab");
  await expect(page.getByRole("link", { name: /Saltar/i })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.locator("#contenido")).toBeFocused();

  // Añadir a la cesta con Enter.
  await tabHastaNombre(page, /^Añadir a la cesta$/);
  await page.keyboard.press("Enter");
  await expect(page.getByText("Añadido a la cesta")).toBeVisible();

  // Ir a la cesta por el enlace del aviso.
  await tabHastaNombre(page, /^Ver la cesta$/i);
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/cesta/);

  // Continuar al pago.
  await tabHastaNombre(page, /^Continuar al pago$/);
  await expect(page.getByRole("link", { name: "Continuar al pago" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { level: 1, name: "Dónde lo mandamos" })).toBeVisible();

  // Rellenar el formulario avanzando con Tab desde el primer campo.
  const nombre = page.getByLabel("Nombre de quien recibe");
  await nombre.focus();
  await page.keyboard.type("Teclado Prueba");
  await tabHasta(page, 'input[type="email"]');
  await page.keyboard.type("teclado@prueba.test");
  await tabHasta(page, 'input[autocomplete="street-address"]');
  await page.keyboard.type("Calle del Foco 1");
  await tabHasta(page, 'input[autocomplete="postal-code"]');
  await page.keyboard.type("28001");
  await tabHasta(page, 'input[autocomplete="address-level2"]');
  await page.keyboard.type("Madrid");

  // Elegir el método de pago con el teclado (las flechas cambian el radio).
  await tabHasta(page, 'input[type="radio"][name="pago"]');
  await page.keyboard.press("Space");
  await expect(page.getByRole("radio", { checked: true })).toHaveCount(1);

  // Confirmar con Enter sobre el botón.
  await tabHastaNombre(page, /Confirmar pedido/);
  await expect(page.getByRole("button", { name: /Confirmar pedido/ })).toBeFocused();
  await page.keyboard.press("Enter");

  await expect(page).toHaveURL(/\/gracias\//);
  // Al llegar, el foco está en el título del pedido.
  await expect(page.getByRole("heading", { level: 1 })).toBeFocused();
});

test("la paleta de comandos del panel se abre con Ctrl+K y se cierra con Escape", async ({ page }) => {
  await sinBannerDeCookies(page);
  await page.goto("/admin/entrar");
  await page.getByLabel("Correo").fill("teclado@prueba.test");
  await page.getByLabel("Clave").fill("lote");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { level: 1, name: "Qué hay que hacer" })).toBeVisible();
  await page.keyboard.press("Control+k");
  await expect(page.getByRole("combobox", { name: /Buscar página/ })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog", { name: "Paleta de comandos" })).toBeHidden();
});
