import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it } from "node:test";
import { createDemoStore } from "@/infrastructure/demo/demo-store";
import { createDemoSupplierRepository } from "@/infrastructure/demo/demo-supplier-repository";
import { seedProducts, seedSuppliers } from "@/infrastructure/demo/seed";
import { supplierInput } from "./helpers/fixtures";
import { installMemoryStorage, uninstallStorage } from "./helpers/memory-storage";

let store: ReturnType<typeof createDemoStore>;
let repo: ReturnType<typeof createDemoSupplierRepository>;

beforeEach(() => {
  installMemoryStorage();
  store = createDemoStore();
  repo = createDemoSupplierRepository(store);
});
afterEach(uninstallStorage);

describe("repositorio demo de proveedores", () => {
  it("lista y crea proveedores", async () => {
    assert.equal((await repo.list()).length, seedSuppliers.length);
    await repo.save(supplierInput());
    const [first] = await repo.list();
    assert.equal(first.name, "Taller Nuevo");
    assert.equal(first.contactEmail, "hola@taller.example");
  });

  it("edita un proveedor", async () => {
    const target = seedSuppliers[0];
    await repo.save(supplierInput({ id: target.id, name: "Otro nombre" }));
    assert.equal((await repo.list()).find((s) => s.id === target.id)?.name, "Otro nombre");
  });

  it("falla al editar uno que no existe", async () => {
    await assert.rejects(repo.save(supplierInput({ id: "fantasma" })), /ya no está/);
  });

  it("archivar un proveedor oculta sus piezas", async () => {
    const target = seedSuppliers[0];
    await repo.save(supplierInput({ id: target.id, active: false }));
    const products = store.read().products;
    const own = products.filter((p) => p.supplierId === target.id);
    assert.ok(own.length > 0);
    assert.ok(own.every((p) => !p.active));
    const others = products.filter((p) => p.supplierId !== target.id);
    assert.deepEqual(
      others.map((p) => p.active),
      seedProducts.filter((p) => p.supplierId !== target.id).map((p) => p.active),
    );
  });

  it("no borra un proveedor con piezas, pero sí uno vacío", async () => {
    await assert.rejects(repo.remove(seedSuppliers[0].id), /piezas/);
    await repo.save(supplierInput());
    const [created] = await repo.list();
    await repo.remove(created.id);
    assert.equal((await repo.list()).length, seedSuppliers.length);
  });
});
