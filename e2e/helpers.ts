import AxeBuilder from "@axe-core/playwright";
import { expect, type Page, type TestInfo } from "@playwright/test";
import { CONSENT_KEY, rejectAll } from "../src/domain/consent/consent";

export const CLIENTE = {
  nombre: "Lucía Prueba",
  email: "lucia@prueba.test",
  direccion: "Calle Mayor 12",
  postal: "28013",
  ciudad: "Madrid",
};

/** Deja ya decidido el banner de cookies (rechazadas) para que no tape nada. Llamar antes de `goto`. */
export async function sinBannerDeCookies(page: Page) {
  const record = JSON.stringify(rejectAll());
  await page.addInitScript(
    ([key, value]) => {
      if (!window.localStorage.getItem(key as string)) window.localStorage.setItem(key as string, value as string);
    },
    [CONSENT_KEY, record],
  );
}

/** Abre la ficha de una pieza y la añade a la cesta. */
export async function anadirPieza(page: Page, slug: string, cantidad = 1) {
  await page.goto(`/producto/${slug}`);
  for (let i = 1; i < cantidad; i += 1) await page.getByRole("button", { name: "Añadir una unidad" }).click();
  await page.getByRole("button", { name: "Añadir a la cesta" }).click();
  await expect(page.getByText("Añadido a la cesta")).toBeVisible();
}

/** Rellena el pago como invitado y confirma. Devuelve el número de pedido. */
export async function pagarComoInvitado(
  page: Page,
  metodo: "Transferencia" | "Contra entrega" = "Contra entrega",
  cliente = CLIENTE,
): Promise<string> {
  await page.goto("/pago");
  await page.getByLabel("Nombre de quien recibe").fill(cliente.nombre);
  await page.getByLabel("Correo", { exact: true }).fill(cliente.email);
  await page.getByLabel("Dirección", { exact: true }).fill(cliente.direccion);
  await page.getByLabel("Código postal").fill(cliente.postal);
  await page.getByLabel("Ciudad").fill(cliente.ciudad);
  await page.getByRole("radio", { name: new RegExp(metodo) }).check();
  await page.getByRole("button", { name: /Confirmar pedido/ }).click();
  await page.waitForURL(/\/gracias\//);
  const numero = decodeURIComponent(new URL(page.url()).pathname.split("/").pop() ?? "");
  expect(numero).toMatch(/^CL-/);
  return numero;
}

export async function entrarAlPanel(page: Page, correo = "admin@prueba.test") {
  await page.goto("/admin/entrar");
  await page.getByLabel("Correo").fill(correo);
  await page.getByLabel("Clave").fill("lote");
  await page.getByRole("button", { name: "Entrar" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Qué hay que hacer" })).toBeVisible();
}

/**
 * Pasa axe (WCAG 2.1 A/AA) sobre la página. Falla con violaciones serias o críticas;
 * las menores se guardan como anotación para documentarlas en docs/a11y.md.
 */
export async function sinViolacionesGraves(page: Page, testInfo: TestInfo, nombre: string) {
  const resultado = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
  const resumen = (v: (typeof resultado.violations)[number]) =>
    `${v.id} (${v.impact}): ${v.help} → ${v.nodes.slice(0, 3).map((n) => n.target.join(" ")).join(" | ")}`;
  for (const v of resultado.violations.filter((v) => v.impact !== "serious" && v.impact !== "critical")) {
    testInfo.annotations.push({ type: `axe-menor ${nombre}`, description: resumen(v) });
  }
  const graves = resultado.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
  expect(graves.map(resumen), `Violaciones graves de accesibilidad en ${nombre}`).toEqual([]);
}
