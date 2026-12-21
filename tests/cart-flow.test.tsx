import "./helpers/dom";
import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it } from "node:test";
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Link, Route, Routes } from "react-router-dom";
import { euros as formatEuros } from "@/domain/shared/money";
import { CartPage } from "@/ui/pages/store/CartPage";
import { CatalogPage } from "@/ui/pages/store/CatalogPage";
import { lamp, soap } from "./helpers/demo-env";
import { ShopHarness } from "./helpers/shop-harness";

/** Testing Library colapsa los espacios del DOM (incluido el NBSP del formato de moneda); el texto buscado, no. */
const euros = (cents: number) => formatEuros(cents).replace(/\s/g, " ");

function renderShop(options: Parameters<typeof ShopHarness>[0] extends infer P ? Omit<P & object, "children"> : never = {}) {
  return render(
    <ShopHarness {...options}>
      <Link to="/cesta">ir a la cesta</Link>
      <Routes>
        <Route path="/catalogo" element={<CatalogPage />} />
        <Route path="/cesta" element={<CartPage />} />
        <Route path="/pago" element={<p>pantalla de pago</p>} />
      </Routes>
    </ShopHarness>,
  );
}

describe("componentes: flujo de la cesta", () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => cleanup());

  it("añade una pieza desde el catálogo y aparece en la cesta", async () => {
    const user = userEvent.setup();
    renderShop({ route: "/catalogo" });
    await user.click(await screen.findByRole("button", { name: `Añadir ${soap.name} a la cesta` }));
    // La tarjeta pasa a «En cesta» y ya no se puede añadir otra vez desde ahí.
    assert.ok(await screen.findByRole("button", { name: "En cesta" }));
    await user.click(screen.getByRole("link", { name: "ir a la cesta" }));
    assert.ok(await screen.findByRole("heading", { name: "Lo que te llevas" }));
    const list = screen.getByRole("list", { name: "Líneas de la cesta" });
    assert.ok(within(list).getByText(soap.name));
    assert.ok(within(list).getAllByText(euros(soap.priceCents)).length >= 1);
  });

  it("cambia la cantidad, recalcula el total y respeta el stock", async () => {
    const user = userEvent.setup();
    renderShop({ route: "/cesta", initialCart: [{ productId: lamp.id, variantId: null, qty: 1 }] });
    const more = await screen.findByRole("button", { name: `Añadir una unidad de ${lamp.name}` });
    await user.click(more);
    assert.ok(screen.getByText(`${lamp.name}: cantidad 2`));
    const summary = document.querySelector(".summary") as HTMLElement;
    assert.ok(within(summary).getAllByText(euros(lamp.priceCents * 2)).length >= 1);
    await user.click(screen.getByRole("button", { name: `Quitar una unidad de ${lamp.name}` }));
    assert.ok(screen.getByText(`${lamp.name}: cantidad 1`));
    // Con el stock de la lámpara en la cesta, el botón de añadir se bloquea.
    const stock = lamp.stock ?? 0;
    for (let index = 1; index < stock; index += 1) await user.click(more);
    assert.equal((more as HTMLButtonElement).disabled, true);
  });

  it("quitar la última unidad vacía la cesta", async () => {
    const user = userEvent.setup();
    renderShop({ route: "/cesta", initialCart: [{ productId: soap.id, variantId: null, qty: 1 }] });
    await user.click(await screen.findByRole("button", { name: `Quitar una unidad de ${soap.name}` }));
    assert.ok(await screen.findByText("La cesta está vacía."));
    assert.equal(screen.queryByRole("button", { name: "Vaciar cesta" }), null);
  });

  it("vaciar la cesta quita todas las líneas", async () => {
    const user = userEvent.setup();
    renderShop({
      route: "/cesta",
      initialCart: [
        { productId: soap.id, variantId: null, qty: 2 },
        { productId: lamp.id, variantId: null, qty: 1 },
      ],
    });
    await user.click(await screen.findByRole("button", { name: "Vaciar cesta" }));
    assert.ok(await screen.findByText("La cesta está vacía."));
  });

  it("aplica un cupón válido y rechaza uno que no existe", async () => {
    const user = userEvent.setup();
    renderShop({ route: "/cesta", initialCart: [{ productId: lamp.id, variantId: null, qty: 1 }] });
    const input = await screen.findByRole("textbox", { name: "Código de cupón" });
    const apply = screen.getByRole("button", { name: "Aplicar" });
    assert.equal((apply as HTMLButtonElement).disabled, true);

    await user.type(input, "NOEXISTE");
    await user.click(apply);
    const alert = await screen.findByRole("alert");
    assert.match(alert.textContent ?? "", /cup[oó]n/i);

    await user.clear(input);
    await user.type(input, "bienvenida10");
    await user.click(screen.getByRole("button", { name: "Aplicar" }));
    assert.ok(await screen.findByText(/Cupón BIENVENIDA10/));
    const summary = document.querySelector(".summary") as HTMLElement;
    assert.ok(within(summary).getByText(/Descuento \(BIENVENIDA10\)/));
    assert.ok(within(summary).getByText(`−${euros(Math.round(lamp.priceCents * 0.1))}`));
    await user.click(screen.getByRole("button", { name: "Quitar" }));
    assert.equal(screen.queryByText(/Descuento/), null);
  });

  it("el enlace de continuar apunta al pago", async () => {
    renderShop({ route: "/cesta", initialCart: [{ productId: soap.id, variantId: null, qty: 1 }] });
    const link = await screen.findByRole("link", { name: "Continuar al pago" });
    assert.equal(link.getAttribute("href"), "/pago");
  });
});
