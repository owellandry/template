import assert from "node:assert/strict";
import { beforeEach, describe, it } from "node:test";
import { applyBulkPatch, archiveInput, bulkPatchProblem, duplicateInput, filterByArchive, scaleCents } from "@/domain/product/bulk";
import { normalizeProduct } from "@/domain/product/product-rules";
import { seedProducts, seedSuppliers } from "@/infrastructure/demo/seed";
import { createDemoProductRepository } from "@/infrastructure/demo/demo-product-repository";
import { createDemoStore } from "@/infrastructure/demo/demo-store";
import { product } from "./helpers/fixtures";
import { installMemoryStorage, MemoryStorage } from "./helpers/memory-storage";

const earrings = seedProducts.find((entry) => entry.slug === "pendientes-de-laton");

describe("piezas: edición masiva, copia y archivo", () => {
  beforeEach(() => {
    installMemoryStorage(new MemoryStorage());
  });

  it("escala precios en % sin bajar de un céntimo", () => {
    assert.equal(scaleCents(1000, 10), 1100);
    assert.equal(scaleCents(1000, -15), 850);
    assert.equal(scaleCents(333, 10), 366);
    assert.equal(scaleCents(1, -90), 1);
  });

  it("valida el cambio masivo", () => {
    assert.match(bulkPatchProblem({}) ?? "", /Elige/);
    assert.match(bulkPatchProblem({ pricePercent: 0 }) ?? "", /distinto de cero/);
    assert.match(bulkPatchProblem({ pricePercent: -95 }) ?? "", /entre/);
    assert.match(bulkPatchProblem({ category: "a" }) ?? "", /categoría/);
    assert.equal(bulkPatchProblem({ active: false }), null);
  });

  it("aplica el porcentaje al precio y a las variantes, y cambia categoría, proveedor y visibilidad", () => {
    assert.ok(earrings);
    const input = applyBulkPatch(earrings, { pricePercent: 10, category: " Regalos ", supplierId: seedSuppliers[1].id, active: false });
    assert.equal(input.category, "Regalos");
    assert.equal(input.supplierId, seedSuppliers[1].id);
    assert.equal(input.active, false);
    assert.deepEqual(input.variants?.map((variant) => variant.priceCents), [3080, 3520]);
    assert.equal(input.variants?.[0]?.id, earrings.variants[0]?.id, "conserva los ids de variante");
    const normalized = normalizeProduct(input, seedProducts, seedSuppliers);
    assert.equal(normalized.priceCents, 3080, "con variantes manda la más barata");
  });

  it("mostrar una pieza archivada la saca del archivo", () => {
    const archived = product({ archived: true, active: false });
    assert.equal(applyBulkPatch(archived, { active: true }).archived, false);
  });

  it("duplica oculta, con otro nombre, slug y SKU y sin ids", () => {
    assert.ok(earrings);
    const copy = duplicateInput(earrings, seedProducts);
    assert.equal(copy.id, undefined);
    assert.equal(copy.name, "Pendientes de latón (copia)");
    assert.equal(copy.active, false);
    assert.equal(copy.featured, false);
    assert.notEqual(copy.slug, earrings.slug);
    assert.ok((copy.variants ?? []).every((variant) => variant.id === undefined));
    assert.notEqual(copy.supplierSku, earrings.supplierSku);
  });

  it("archivar oculta y se guarda; el listado por defecto no la enseña", async () => {
    const repo = createDemoProductRepository(createDemoStore());
    const [first] = await repo.list();
    assert.ok(first);
    await repo.save(archiveInput(first, true));
    const after = await repo.list();
    const saved = after.find((entry) => entry.id === first.id);
    assert.equal(saved?.archived, true);
    assert.equal(saved?.active, false);
    assert.ok(!filterByArchive(after, "activas").some((entry) => entry.id === first.id));
    assert.ok(filterByArchive(after, "archivadas").some((entry) => entry.id === first.id));
    assert.equal(filterByArchive(after, "todas").length, after.length);

    await repo.save(archiveInput(saved as NonNullable<typeof saved>, false));
    const restored = (await repo.list()).find((entry) => entry.id === first.id);
    assert.equal(restored?.archived, false);
    assert.equal(restored?.active, false, "desarchivar la deja oculta");
  });

  it("duplicar crea una pieza nueva con sus variantes", async () => {
    assert.ok(earrings);
    const repo = createDemoProductRepository(createDemoStore());
    const before = await repo.list();
    await repo.save(duplicateInput(earrings, before));
    const after = await repo.list();
    assert.equal(after.length, before.length + 1);
    const copy = after.find((entry) => entry.name.endsWith("(copia)"));
    assert.equal(copy?.variants.length, 2);
    assert.ok(copy?.variants.every((variant) => !earrings.variants.some((old) => old.id === variant.id)));
  });
});
