import { expect, test } from "@playwright/test";

test.describe("Páginas legales y cookies", () => {
  for (const [slug, titulo] of [
    ["terminos", /Términos/i],
    ["privacidad", /Privacidad/i],
    ["cookies", /Cookies/i],
    ["aviso-legal", /Aviso legal/i],
    ["devoluciones", /Devoluciones/i],
  ] as const) {
    test(`/legal/${slug} carga`, async ({ page }) => {
      await page.goto(`/legal/${slug}`);
      await expect(page.getByRole("heading", { level: 1 })).toContainText(titulo);
    });
  }

  test("el banner de cookies se puede rechazar y no vuelve", async ({ page }) => {
    await page.goto("/");
    const banner = page.getByRole("dialog", { name: "Cookies y almacenamiento" });
    await expect(banner).toBeVisible();
    await banner.getByRole("button", { name: "Rechazar" }).click();
    await expect(banner).toBeHidden();
    const guardado = await page.evaluate(() => window.localStorage.getItem("casa-lote-consent"));
    expect(JSON.parse(guardado ?? "{}").choices.analytics).toBe(false);

    await page.reload();
    await expect(page.getByRole("link", { name: /Casa Lote|Tienda E2E/ }).first()).toBeVisible();
    await expect(banner).toBeHidden();

    // Desde el pie se puede reabrir.
    await page.getByRole("button", { name: "Configurar cookies" }).click();
    await expect(banner).toBeVisible();
  });
});
