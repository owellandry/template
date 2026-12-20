import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { normalizeSupplier } from "@/domain/supplier/supplier-rules";
import { supplierInput } from "./helpers/fixtures";

describe("reglas de proveedor", () => {
  it("limpia nombre y pasa el correo a minúsculas", () => {
    const result = normalizeSupplier(supplierInput({ name: "  Taller Nuevo " }));
    assert.equal(result.name, "Taller Nuevo");
    assert.equal(result.contactEmail, "hola@taller.example");
  });

  const invalid: [string, object, RegExp][] = [
    ["nombre corto", { name: "x" }, /nombre/],
    ["correo roto", { contactEmail: "no-es-correo" }, /correo/],
    ["país vacío", { country: "" }, /país/],
    ["entrega de 0 días", { leadDays: 0 }, /días/],
    ["entrega de 91 días", { leadDays: 91 }, /días/],
    ["nota larguísima", { notes: "a".repeat(501) }, /nota/],
  ];
  for (const [name, overrides, message] of invalid) {
    it(`rechaza ${name}`, () => {
      assert.throws(() => normalizeSupplier(supplierInput(overrides)), message);
    });
  }

  it("conserva el id al editar", () => {
    assert.equal(normalizeSupplier(supplierInput({ id: "abc" })).id, "abc");
  });
});
