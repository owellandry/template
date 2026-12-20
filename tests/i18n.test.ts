import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";
import { formatMoney } from "@/domain/shared/money";
import {
  availableLocales,
  currentLocale,
  dictionaries,
  languageSelectorVisible,
  localeTag,
  setLocale,
  t,
} from "@/ui/i18n/i18n";
import { es } from "@/ui/i18n/es";

describe("i18n", () => {
  afterEach(() => {
    setLocale("es");
  });

  it("español por defecto y selector oculto con un solo idioma", () => {
    assert.equal(currentLocale(), "es");
    assert.deepEqual(availableLocales(), ["es"]);
    assert.equal(languageSelectorVisible(), false);
  });

  it("t devuelve el texto y sustituye parámetros", () => {
    assert.equal(t("shell.nav.catalog"), "Catálogo");
    assert.equal(t("shell.nav.cartCount", { count: 3 }), "Cesta (3)");
    assert.equal(t("legal.missing", { fields: "NIF/CIF" }), "Faltan datos del titular (NIF/CIF). Complétalos en la instalación o en Ajustes.");
  });

  it("no cambia a un idioma que no existe", () => {
    assert.equal(setLocale("fr"), false);
    assert.equal(currentLocale(), "es");
  });

  it("cae al español si a otro idioma le falta una clave", () => {
    dictionaries.test = { ...es, "shell.nav.catalog": "Catalog" };
    try {
      assert.equal(languageSelectorVisible(), true);
      setLocale("test");
      assert.equal(t("shell.nav.catalog"), "Catalog");
      assert.equal(t("shell.nav.track"), "Seguimiento");
    } finally {
      delete dictionaries.test;
    }
  });

  it("da formato de dinero por locale", () => {
    assert.equal(localeTag(), "es-ES");
    assert.match(formatMoney(1850, "EUR"), /18,50/);
    assert.match(formatMoney(1850, "USD", "en-US"), /\$18\.50/);
  });
});
