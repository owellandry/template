import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { formatIban, ibanProblem, isValidIban, normalizeIban } from "@/domain/payment/iban";

describe("IBAN", () => {
  it("acepta IBAN reales de ejemplo, con o sin espacios y en minúsculas", () => {
    assert.ok(isValidIban("ES91 2100 0418 4502 0005 1332"));
    assert.ok(isValidIban("es9121000418450200051332"));
    assert.ok(isValidIban("GB82 WEST 1234 5698 7654 32"));
    assert.ok(isValidIban("DE89 3704 0044 0532 0130 00"));
    assert.ok(isValidIban("FR14 2004 1010 0505 0001 3M02 606"));
  });

  it("rechaza un dígito cambiado (checksum mod-97)", () => {
    assert.equal(isValidIban("ES91 2100 0418 4502 0005 1333"), false);
    assert.equal(isValidIban("GB82 WEST 1234 5698 7654 33"), false);
  });

  it("rechaza el IBAN de ejemplo de la marca", () => {
    assert.equal(isValidIban("ES00 0000 0000 0000 0000 0000"), false);
  });

  it("rechaza longitud incorrecta para el país y formatos raros", () => {
    assert.equal(isValidIban("ES91 2100 0418 4502 0005 133"), false);
    assert.equal(isValidIban("ES91 2100 0418 4502 0005 1332 0"), false);
    assert.equal(isValidIban(""), false);
    assert.equal(isValidIban("1234"), false);
    assert.equal(isValidIban("ES91-2100-0418-4502-0005-1332"), false);
  });

  it("normaliza y da formato en grupos de cuatro", () => {
    assert.equal(normalizeIban(" es91 2100 "), "ES912100");
    assert.equal(formatIban("es9121000418450200051332"), "ES91 2100 0418 4502 0005 1332");
  });

  it("explica el problema en español", () => {
    assert.match(ibanProblem("") ?? "", /Escribe el IBAN/);
    assert.match(ibanProblem("ES00 0000 0000 0000 0000 0000") ?? "", /no es válido/);
    assert.equal(ibanProblem("ES91 2100 0418 4502 0005 1332"), null);
  });
});
