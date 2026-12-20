import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { centsToInput, euros, eurosToCents } from "@/domain/shared/money";
import { isEmail, leadText, safeImage, slugify, uniqueSlug } from "@/domain/shared/text";

describe("dinero", () => {
  it("formatea en euros a la española", () => {
    assert.match(euros(1850), /^18,50\s€$/);
  });

  it("convierte a céntimos y rechaza texto raro", () => {
    assert.equal(eurosToCents(" 5 "), 500);
    assert.equal(eurosToCents("0,05"), 5);
    for (const bad of ["", "abc", "1,234", "-3", "1,2,3"]) {
      assert.throws(() => eurosToCents(bad), /importe/);
    }
  });

  it("vuelve a texto de formulario", () => {
    assert.equal(centsToInput(1850), "18,50");
    assert.equal(centsToInput(5), "0,05");
  });
});

describe("texto", () => {
  it("slugify recorta y limpia", () => {
    assert.equal(slugify("  ¡Hola, Mundo!  "), "hola-mundo");
    assert.equal(slugify("a".repeat(100)).length, 60);
  });

  it("uniqueSlug numera los repetidos", () => {
    const existing = [
      { id: "1", slug: "taza" },
      { id: "2", slug: "taza-2" },
    ];
    assert.equal(uniqueSlug("Taza", existing), "taza-3");
    assert.equal(uniqueSlug("Taza", existing, "1"), "taza");
    assert.equal(uniqueSlug("???", []), "pieza");
  });

  it("safeImage solo admite http y https", () => {
    assert.equal(safeImage("https://x.test/a.png"), "https://x.test/a.png");
    assert.equal(safeImage("javascript:alert(1)"), null);
    assert.equal(safeImage("no es url"), null);
    assert.equal(safeImage("  "), null);
  });

  it("isEmail valida lo básico", () => {
    assert.equal(isEmail("a@b.co"), true);
    assert.equal(isEmail("a@b"), false);
    assert.equal(isEmail(`${"a".repeat(120)}@b.co`), false);
  });

  it("leadText distingue singular y plural", () => {
    assert.equal(leadText(1), "Llega en 1 día");
    assert.equal(leadText(4), "Llega en unos 4 días");
  });
});
