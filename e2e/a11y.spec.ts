import { test } from "@playwright/test";
import { anadirPieza, entrarAlPanel, pagarComoInvitado, sinBannerDeCookies, sinViolacionesGraves, CLIENTE } from "./helpers";

test.describe("Accesibilidad (axe)", () => {
  test("tienda", async ({ page }, testInfo) => {
    await sinBannerDeCookies(page);
    const revisar = async (ruta: string, nombre: string) => {
      await page.goto(ruta);
      await page.locator("main, [role=main]").first().waitFor();
      await sinViolacionesGraves(page, testInfo, nombre);
    };

    await revisar("/", "inicio");
    await revisar("/catalogo", "catálogo");
    await revisar("/producto/pendientes-de-laton", "ficha");
    await revisar("/legal/privacidad", "legal");
    await revisar("/seguimiento", "seguimiento");
    await revisar("/cuenta/entrar", "cuenta: entrar");
    await revisar("/cuenta/registro", "cuenta: registro");

    await revisar("/cesta", "cesta vacía");
    await anadirPieza(page, "taza-de-esmalte-verde", 1);
    await revisar("/cesta", "cesta");
    await page.goto("/pago");
    await page.getByRole("heading", { level: 1, name: "Dónde lo mandamos" }).waitFor();
    await sinViolacionesGraves(page, testInfo, "pago");

    const numero = await pagarComoInvitado(page, "Transferencia");
    await sinViolacionesGraves(page, testInfo, "gracias");

    await page.goto("/seguimiento");
    await page.getByLabel("Número de pedido").fill(numero);
    await page.getByLabel("Correo que pusiste al comprar").fill(CLIENTE.email);
    await page.getByRole("button", { name: "Buscar" }).click();
    await page.getByRole("heading", { level: 2, name: numero }).waitFor();
    await sinViolacionesGraves(page, testInfo, "seguimiento con pedido");
  });

  test("banner de cookies y cuenta con sesión", async ({ page }, testInfo) => {
    await page.goto("/");
    await page.getByRole("dialog", { name: "Cookies y almacenamiento" }).waitFor();
    await sinViolacionesGraves(page, testInfo, "banner de cookies");

    await sinBannerDeCookies(page);
    await page.goto("/cuenta/registro");
    const registro = page.locator("main form").first();
    await registro.getByLabel("Nombre").fill("Cliente Axe");
    await registro.getByLabel("Correo").fill("axe@prueba.test");
    await registro.getByLabel("Clave").fill("clave-segura-1");
    await registro.getByRole("button", { name: "Crear cuenta" }).click();
    await page.getByRole("heading", { level: 2, name: "Mis pedidos" }).waitFor();
    await sinViolacionesGraves(page, testInfo, "cuenta");
  });

  test("panel", async ({ page }, testInfo) => {
    await sinBannerDeCookies(page);
    await anadirPieza(page, "manta-de-lana", 1);
    const numero = await pagarComoInvitado(page, "Contra entrega");

    await page.goto("/admin/entrar");
    await sinViolacionesGraves(page, testInfo, "panel: acceso");
    await entrarAlPanel(page);
    await sinViolacionesGraves(page, testInfo, "panel: resumen");

    for (const [ruta, nombre, titulo] of [
      ["/admin/pedidos", "panel: pedidos", "Lo que ha entrado"],
      ["/admin/productos", "panel: piezas", "Piezas"],
      ["/admin/ajustes", "panel: ajustes", "Cómo funciona la tienda"],
    ] as const) {
      await page.goto(ruta);
      await page.getByRole("heading", { level: 1, name: titulo }).waitFor();
      await sinViolacionesGraves(page, testInfo, nombre);
    }

    await page.goto("/admin/pedidos");
    await page.getByRole("link", { name: numero }).click();
    await page.getByRole("heading", { level: 1, name: numero }).waitFor();
    await sinViolacionesGraves(page, testInfo, "panel: ficha de pedido");
  });
});
