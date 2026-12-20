import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { assertBuyer, type CheckoutInput } from "@/domain/checkout/checkout";
import { buyer } from "./helpers/fixtures";

const check = (overrides: Record<string, unknown> = {}) => assertBuyer(buyer(overrides) as CheckoutInput);

describe("datos de compra", () => {
  it("limpia espacios, pasa el correo a minúsculas y pone España por defecto", () => {
    const result = check();
    assert.equal(result.customerName, "Ada Lovelace");
    assert.equal(result.customerEmail, "ada@example.com");
    assert.equal(result.country, "España");
  });

  const invalid: [string, Record<string, unknown>, RegExp][] = [
    ["nombre vacío", { customerName: " " }, /nombre/],
    ["correo roto", { customerEmail: "ada@" }, /correo/],
    ["teléfono largo", { customerPhone: "1".repeat(31) }, /teléfono/],
    ["dirección corta", { addressLine: "ab" }, /dirección/],
    ["ciudad vacía", { city: "" }, /ciudad/],
    ["código postal corto", { postalCode: "12" }, /postal/],
    ["nota larga", { notes: "x".repeat(501) }, /nota/],
    ["pago desconocido", { paymentMethod: "bizum" }, /pagar/],
  ];
  for (const [name, overrides, message] of invalid) {
    it(`rechaza ${name}`, () => {
      assert.throws(() => check(overrides), message);
    });
  }
});
