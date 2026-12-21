import "./helpers/dom";
import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it } from "node:test";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Route, Routes } from "react-router-dom";
import { CatalogPage } from "@/ui/pages/store/CatalogPage";
import { HomePage } from "@/ui/pages/store/HomePage";
import { NewsletterResultPage } from "@/ui/pages/store/NewsletterResultPage";
import { ProductPage } from "@/ui/pages/store/ProductPage";
import { ThanksPage } from "@/ui/pages/store/ThanksPage";
import { soap } from "./helpers/demo-env";
import { ShopHarness } from "./helpers/shop-harness";

function page(route: string) {
  return render(
    <ShopHarness route={route}>
      <Routes>
        <Route path="/" element={<HomePage />} />
        <Route path="/catalogo" element={<CatalogPage />} />
        <Route path="/producto/:slug" element={<ProductPage />} />
        <Route path="/gracias/:number" element={<ThanksPage />} />
        <Route path="/boletin/:estado" element={<NewsletterResultPage />} />
      </Routes>
    </ShopHarness>,
  );
}

describe("componentes: accesibilidad de la tienda", () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => cleanup());

  it("catálogo: los filtros de categoría exponen aria-pressed y el número de resultados se anuncia", async () => {
    const user = userEvent.setup();
    page("/catalogo");
    const all = await screen.findByRole("button", { name: "Todas" });
    assert.equal(all.getAttribute("aria-pressed"), "true");
    assert.match(screen.getByRole("status").textContent ?? "", /piezas?$/);
    assert.ok(screen.getByRole("group", { name: "Categorías" }));
    const category = screen.getByRole("button", { name: soap.category });
    assert.equal(category.getAttribute("aria-pressed"), "false");
    await user.click(category);
    await waitFor(() => assert.equal(screen.getByRole("button", { name: soap.category }).getAttribute("aria-pressed"), "true"));
    assert.equal(screen.getByRole("button", { name: "Todas" }).getAttribute("aria-pressed"), "false");
  });

  it("ficha: cantidades con nombre claro, aviso de añadido en región en vivo", async () => {
    const user = userEvent.setup();
    page(`/producto/${soap.slug}`);
    await screen.findByRole("heading", { name: soap.name });
    assert.ok(screen.getByRole("button", { name: "Quitar una unidad" }));
    await user.click(screen.getByRole("button", { name: "Añadir una unidad" }));
    assert.ok(screen.getByText("Cantidad: 2"));
    const live = screen.getByRole("status");
    assert.equal((live.textContent ?? "").trim(), "");
    await user.click(screen.getByRole("button", { name: "Añadir a la cesta" }));
    assert.match((await screen.findByRole("status")).textContent ?? "", /Añadido a la cesta/);
  });

  it("inicio: el enlace de la pieza destacada conserva su texto visible como nombre", async () => {
    page("/");
    const ticket = await screen.findByRole("link", { name: /Ahora en la mesa/ });
    assert.equal(ticket.hasAttribute("aria-label"), false);
  });

  it("gracias: al llegar el foco va al título", async () => {
    page("/gracias/CL-0000");
    const heading = await screen.findByRole("heading", { name: "Pedido CL-0000" });
    await waitFor(() => assert.equal(document.activeElement, heading));
  });

  it("boletín: cada resultado enseña su mensaje y el error se anuncia como alerta", async () => {
    const ok = page("/boletin/confirmado");
    assert.ok(await screen.findByRole("heading", { name: "Alta confirmada" }));
    assert.ok(screen.getByRole("status"));
    ok.unmount();
    page("/boletin/loquesea");
    assert.ok(await screen.findByRole("heading", { name: "Enlace no válido" }));
    assert.ok(screen.getByRole("alert"));
  });
});
