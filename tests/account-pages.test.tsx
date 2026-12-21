import "./helpers/dom";
import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it } from "node:test";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Route, Routes } from "react-router-dom";
import { NewsletterForm } from "@/ui/components/NewsletterForm";
import { AccountPage } from "@/ui/pages/store/AccountPage";
import {
  CustomerForgotPage,
  CustomerLoginPage,
  CustomerRegisterPage,
  CustomerResetPage,
} from "@/ui/pages/store/AccountAuthPages";
import { createDemoNewsletterRepository } from "@/infrastructure/newsletter/demo-newsletter-repository";
import { ShopHarness } from "./helpers/shop-harness";

function app(route: string) {
  return render(
    <ShopHarness route={route}>
      <Routes>
        <Route path="/cuenta" element={<AccountPage />} />
        <Route path="/cuenta/entrar" element={<CustomerLoginPage />} />
        <Route path="/cuenta/registro" element={<CustomerRegisterPage />} />
        <Route path="/cuenta/recuperar" element={<CustomerForgotPage />} />
        <Route path="/cuenta/restablecer" element={<CustomerResetPage />} />
      </Routes>
    </ShopHarness>,
  );
}

async function register(user: ReturnType<typeof userEvent.setup>) {
  await user.type(await screen.findByLabelText("Nombre"), "Ada Lovelace");
  await user.type(screen.getByLabelText("Correo"), "ada@example.com");
  await user.type(screen.getByLabelText("Clave"), "clave-larga-1");
  await user.click(screen.getByRole("button", { name: "Crear cuenta" }));
}

describe("componentes: cuenta de cliente (demo)", () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => cleanup());

  it("sin sesión, /cuenta lleva a entrar y el login no mezcla el panel", async () => {
    app("/cuenta");
    assert.ok(await screen.findByRole("heading", { name: "Entrar en tu cuenta" }));
    assert.equal(screen.getByRole("link", { name: "Ir al panel" }).getAttribute("href"), "/admin/entrar");
    assert.ok(screen.getByRole("link", { name: "Seguir como invitado" }));
  });

  it("registra, enseña los datos, guarda una dirección y cierra sesión", async () => {
    const user = userEvent.setup();
    app("/cuenta/registro");
    await register(user);
    assert.ok(await screen.findByRole("heading", { name: "Hola, Ada Lovelace." }));
    assert.ok(await screen.findByText("Todavía no tienes pedidos en esta cuenta."));

    await user.click(screen.getByRole("button", { name: "Añadir una dirección" }));
    await user.type(screen.getByLabelText("Nombre de quien recibe"), "Ada Lovelace");
    await user.type(screen.getByLabelText("Dirección"), "Calle Mayor 1");
    await user.type(screen.getByLabelText("Código postal"), "28001");
    await user.type(screen.getByLabelText("Ciudad"), "Madrid");
    await user.click(screen.getByRole("button", { name: "Guardar dirección" }));
    assert.ok(await screen.findByText(/Calle Mayor 1, 28001 Madrid/));
    assert.ok(screen.getByText(/Predeterminada/));

    await user.click(screen.getByRole("button", { name: "Cerrar sesión" }));
    assert.ok(await screen.findByRole("heading", { name: "Entrar en tu cuenta" }));
  });

  it("avisa de los errores con role alert", async () => {
    const user = userEvent.setup();
    app("/cuenta/registro");
    await user.type(await screen.findByLabelText("Nombre"), "Ada Lovelace");
    await user.type(screen.getByLabelText("Correo"), "ada@example.com");
    await user.type(screen.getByLabelText("Clave"), "corta");
    // La validación nativa (minLength) la salta el envío programático: se prueba la regla de la app.
    const form = document.querySelector("form") as HTMLFormElement;
    form.noValidate = true;
    await user.click(screen.getByRole("button", { name: "Crear cuenta" }));
    assert.match((await screen.findByRole("alert")).textContent ?? "", /8 caracteres/);
  });

  it("entra con la cuenta creada y rechaza una clave errónea", async () => {
    const user = userEvent.setup();
    const first = app("/cuenta/registro");
    await register(user);
    await screen.findByRole("heading", { name: "Hola, Ada Lovelace." });
    await user.click(screen.getByRole("button", { name: "Cerrar sesión" }));
    first.unmount();

    app("/cuenta/entrar");
    await user.type(await screen.findByLabelText("Correo"), "ada@example.com");
    await user.type(screen.getByLabelText("Clave"), "mala-clave-123");
    await user.click(screen.getByRole("button", { name: "Entrar" }));
    assert.equal((await screen.findByRole("alert")).textContent, "Correo o clave incorrectos.");
    await user.clear(screen.getByLabelText("Clave"));
    await user.type(screen.getByLabelText("Clave"), "clave-larga-1");
    await user.click(screen.getByRole("button", { name: "Entrar" }));
    assert.ok(await screen.findByRole("heading", { name: "Hola, Ada Lovelace." }));
  });

  it("recupera la clave (demo): pide el enlace, elige otra y entra con ella", async () => {
    const user = userEvent.setup();
    const first = app("/cuenta/registro");
    await register(user);
    await screen.findByRole("heading", { name: "Hola, Ada Lovelace." });
    await user.click(screen.getByRole("button", { name: "Cerrar sesión" }));
    first.unmount();

    const forgot = app("/cuenta/recuperar");
    await user.type(await screen.findByLabelText("Correo"), "ada@example.com");
    await user.click(screen.getByRole("button", { name: "Enviar el enlace" }));
    assert.ok(await screen.findByText("Si ese correo tiene cuenta, te hemos enviado un enlace."));
    forgot.unmount();

    app("/cuenta/restablecer");
    await user.type(await screen.findByLabelText("Clave nueva"), "otra-clave-999");
    await user.click(screen.getByRole("button", { name: "Guardar la clave" }));
    await waitFor(() => assert.ok(screen.getByText("Clave cambiada. Ya puedes entrar con ella.")));
  });
});

describe("componentes: newsletter", () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => cleanup());

  it("en demo se confirma al instante; sin casilla pide el consentimiento", async () => {
    const user = userEvent.setup();
    render(
      <ShopHarness>
        <NewsletterForm repository={createDemoNewsletterRepository(localStorage)} />
      </ShopHarness>,
    );
    await user.type(screen.getByLabelText("Tu correo"), "ana@example.com");
    await user.click(screen.getByRole("button", { name: "Apuntarme" }));
    assert.match((await screen.findByRole("alert")).textContent ?? "", /casilla/);
    await user.click(screen.getByRole("checkbox"));
    await user.click(screen.getByRole("button", { name: "Apuntarme" }));
    assert.ok(await screen.findByText("Listo, te hemos apuntado."));
  });

  it("con doble opt-in (Supabase) avisa de que hay que confirmar por correo", async () => {
    const user = userEvent.setup();
    render(
      <ShopHarness>
        <NewsletterForm repository={{ subscribe: async () => ({ status: "pending" }) }} />
      </ShopHarness>,
    );
    await user.type(screen.getByLabelText("Tu correo"), "ana@example.com");
    await user.click(screen.getByRole("checkbox"));
    await user.click(screen.getByRole("button", { name: "Apuntarme" }));
    assert.match((await screen.findByRole("status")).textContent ?? "", /pulsa el enlace para confirmar/);
  });
});
