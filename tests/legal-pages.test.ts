import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { holder, isLegalSlug, LEGAL_SLUGS, legalDocument, missingLegalData } from "@/domain/legal/legal-pages";
import { defaultBrand, type Brand } from "@/domain/shared/brand";
import { brandProblem, migrateSetup, normalizeSetup, defaultSetupConfig } from "@/domain/setup/setup-config";

const complete: Brand = {
  ...defaultBrand,
  name: "Casa Lote",
  legalName: "Casa Lote SL",
  taxId: "B12345678",
  address: "Calle Mayor 1, Madrid",
  supportEmail: "hola@casalote.es",
};

describe("páginas legales", () => {
  it("hay cinco y todas se rellenan con los datos de la marca", () => {
    assert.equal(LEGAL_SLUGS.length, 5);
    for (const slug of LEGAL_SLUGS) {
      const doc = legalDocument(slug, complete);
      const text = JSON.stringify(doc);
      assert.ok(doc.sections.length >= 2, slug);
      assert.match(text, /hola@casalote\.es/, slug);
    }
    assert.match(JSON.stringify(legalDocument("aviso-legal", complete)), /B12345678/);
  });

  it("devoluciones menciona los 14 días de desistimiento", () => {
    assert.match(JSON.stringify(legalDocument("devoluciones", complete)), /14 días/);
  });

  it("marca los datos que faltan en vez de dejar huecos", () => {
    assert.deepEqual(missingLegalData(defaultBrand), ["razón social", "NIF/CIF", "dirección"]);
    assert.deepEqual(missingLegalData(complete), []);
    assert.match(holder(defaultBrand).taxId, /completa este dato/);
  });

  it("reconoce los slugs válidos", () => {
    assert.equal(isLegalSlug("privacidad"), true);
    assert.equal(isLegalSlug("otra"), false);
    assert.equal(isLegalSlug(undefined), false);
  });

  it("la configuración migra y valida los datos fiscales opcionales", () => {
    const config = defaultSetupConfig();
    const migrated = migrateSetup({ ...config, brand: { name: "X Tienda", supportEmail: "a@b.es", bankHolder: "A", bankIban: "" } });
    assert.equal(migrated?.brand.taxId, "");
    assert.equal(brandProblem({ ...complete, taxId: "??" }), "El NIF/CIF no es válido.");
    assert.equal(brandProblem(complete), null);
    assert.equal(normalizeSetup({ ...config, brand: { ...complete, taxId: " B12345678 " } }).brand.taxId, "B12345678");
  });
});
