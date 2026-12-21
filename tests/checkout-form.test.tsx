import "./helpers/dom";
import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it } from "node:test";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Route, Routes, useParams } from "react-router-dom";
import { CheckoutPage } from "@/ui/pages/store/CheckoutPage";
import { soap } from "./helpers/demo-env";
import { ShopHarness, type HarnessOptions } from "./helpers/shop-harness";

const cart = [{ productId: soap.id, variantId: null, qty: 2 }];

function Thanks() {
  const { number } = useParams();
  return <p>pedido {number}</p>;
}

function renderCheckout(options: HarnessOptions = {}) {
  return render(
    <ShopHarness route="/pago" initialCart={cart} {...options}>
      <Routes>
        <Route path="/pago" element={<CheckoutPage />} />
        <Route path="/gracias/:number" element={<Thanks />} />
      </Routes>
    </ShopHarness>,
  );
}

async function fill(user: ReturnType<typeof userEvent.setup>, values: Record<string, string>) {
  for (const [label, value] of Object.entries(values)) {
    const field = await screen.findByLabelText(label);
    await user.clear(field);
    if (value) await user.type(field, value);
  }
}

const valid = {
  "Nombre de quien recibe": "Ada Lovelace",
  Correo: "ada@example.com",
  Dirección: "Calle Mayor 1",
  "Código postal": "28001",
  Ciudad: "Madrid",
};

/** Envía el formulario sin pasar por la validación nativa del navegador: así se prueban las reglas de la app. */
const submit = () => fireEvent.submit(document.querySelector("form.checkout-grid") as HTMLFormElement);

describe("componentes: formulario de pago", () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => cleanup());

  it("los campos llevan autocompletado y los métodos de pago están en un grupo con leyenda", async () => {
    renderCheckout();
    assert.equal((await screen.findByLabelText("Correo")).getAttribute("autocomplete"), "email");
    assert.equal(screen.getByLabelText("Código postal").getAttribute("autocomplete"), "postal-code");
    assert.equal(screen.getByLabelText("Dirección").getAttribute("autocomplete"), "street-address");
    const group = screen.getByRole("group", { name: "Cómo pagas" });
    assert.ok(group);
    assert.ok(screen.getByRole("radio", { name: /Transferencia/ }));
    assert.ok(screen.getByRole("radio", { name: /Contra entrega/ }));
  });

  it("valida el nombre, el correo, la dirección y el código postal con avisos anunciados", async () => {
    const user = userEvent.setup();
    renderCheckout();
    await fill(user, { ...valid, "Nombre de quien recibe": "A" });
    submit();
    assert.equal((await screen.findByRole("alert")).textContent, "Escribe el nombre de quien recibe.");

    await fill(user, { "Nombre de quien recibe": "Ada Lovelace", Correo: "no-es-correo" });
    submit();
    assert.equal((await screen.findByRole("alert")).textContent, "El correo no es válido.");

    await fill(user, { Correo: "ada@example.com", Dirección: "ab" });
    submit();
    assert.equal((await screen.findByRole("alert")).textContent, "Escribe la dirección.");

    await fill(user, { Dirección: "Calle Mayor 1", "Código postal": "1" });
    submit();
    assert.equal((await screen.findByRole("alert")).textContent, "Escribe el código postal.");
  });

  it("con datos válidos crea el pedido y va a la página de gracias", async () => {
    const user = userEvent.setup();
    renderCheckout();
    await fill(user, valid);
    await user.click(screen.getByRole("radio", { name: /Contra entrega/ }));
    await user.click(screen.getByRole("button", { name: /Confirmar pedido/ }));
    const done = await screen.findByText(/^pedido CL-/);
    assert.match(done.textContent ?? "", /^pedido CL-\d{4}-\d+$/);
  });

  it("la opción de tarjeta solo aparece si el admin la activa y la pasarela responde", async () => {
    const off = renderCheckout({ settings: { cardEnabled: true }, cardAvailable: false });
    await screen.findByLabelText("Correo");
    assert.equal(screen.queryByRole("radio", { name: /Tarjeta/ }), null);
    off.unmount();

    const notEnabled = renderCheckout({ settings: { cardEnabled: false }, cardAvailable: true });
    await screen.findByLabelText("Correo");
    assert.equal(screen.queryByRole("radio", { name: /Tarjeta/ }), null);
    notEnabled.unmount();

    renderCheckout({ settings: { cardEnabled: true }, cardAvailable: true });
    assert.ok(await screen.findByRole("radio", { name: /Tarjeta/ }));
  });

  it("sin nada en la cesta no hay nada que pagar", async () => {
    renderCheckout({ initialCart: [] });
    assert.ok(await screen.findByRole("heading", { name: "No hay nada que pagar." }));
  });

  it("sin sesión ofrece entrar; con sesión precarga los datos de la cuenta", async () => {
    const user = userEvent.setup();
    const guest = renderCheckout();
    assert.ok(await screen.findByRole("link", { name: "Entrar" }));
    guest.unmount();

    // El almacén de cuentas demo vive en localStorage: se crea una cuenta con dirección y se abre el pago.
    const { createDemoCustomerAccount } = await import("@/infrastructure/demo/demo-customer-account");
    const { demoEnv } = await import("./helpers/demo-env");
    const account = createDemoCustomerAccount(localStorage, demoEnv().store);
    await account.register({ name: "Ada Lovelace", email: "ada@example.com", password: "clave-larga-1" });
    await account.saveAddress({
      label: "Casa",
      fullName: "Ada Lovelace",
      phone: "600111222",
      addressLine: "Calle Mayor 1",
      city: "Madrid",
      postalCode: "28001",
      country: "España",
      isDefault: true,
    });
    renderCheckout();
    await screen.findByText("Hemos rellenado tus datos de Mi cuenta.");
    await waitFor(() => assert.equal((screen.getByLabelText("Correo") as HTMLInputElement).value, "ada@example.com"));
    assert.equal((screen.getByLabelText("Dirección") as HTMLInputElement).value, "Calle Mayor 1");
    assert.equal((screen.getByLabelText("Ciudad") as HTMLInputElement).value, "Madrid");
    assert.equal((screen.getByLabelText("Teléfono, si quieres") as HTMLInputElement).value, "600111222");
    // Se puede cambiar lo precargado.
    await user.clear(screen.getByLabelText("Ciudad"));
    await user.type(screen.getByLabelText("Ciudad"), "Getafe");
    assert.equal((screen.getByLabelText("Ciudad") as HTMLInputElement).value, "Getafe");
  });
});
