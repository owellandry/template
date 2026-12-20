import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it } from "node:test";
import { createDemoProductRepository } from "@/infrastructure/demo/demo-product-repository";
import { createDemoStore } from "@/infrastructure/demo/demo-store";
import { seedProducts } from "@/infrastructure/demo/seed";
import { productInput } from "./helpers/fixtures";
import { installMemoryStorage, uninstallStorage } from "./helpers/memory-storage";

let repo: ReturnType<typeof createDemoProductRepository>;

beforeEach(() => {
  installMemoryStorage();
  repo = createDemoProductRepository(createDemoStore());
});
afterEach(uninstallStorage);

describe("repositorio demo de piezas", () => {
  it("lista las piezas de ejemplo", async () => {
    assert.equal((await repo.list()).length, seedProducts.length);
  });

  it("crea una pieza al principio con id y fecha", async () => {
    await repo.save(productInput({ name: "Jarra de barro" }));
    const [first] = await repo.list();
    assert.equal(first.name, "Jarra de barro");
    assert.ok(first.id);
    assert.ok(first.createdAt);
  });

  it("edita una pieza existente", async () => {
    const target = seedProducts[0];
    await repo.save(productInput({ id: target.id, name: "Nombre nuevo", priceCents: 999 }));
    const edited = (await repo.list()).find((entry) => entry.id === target.id);
    assert.equal(edited?.name, "Nombre nuevo");
    assert.equal(edited?.priceCents, 999);
    assert.equal(edited?.createdAt, target.createdAt);
  });

  it("falla al editar una pieza que no existe", async () => {
    await assert.rejects(repo.save(productInput({ id: "fantasma" })), /ya no está/);
  });

  it("valida con las reglas del dominio", async () => {
    await assert.rejects(repo.save(productInput({ priceCents: 0 })), /precio/);
  });

  it("borra una pieza sin pedidos", async () => {
    await repo.save(productInput());
    const [created] = await repo.list();
    await repo.remove(created.id);
    assert.equal(
      (await repo.list()).some((entry) => entry.id === created.id),
      false,
    );
  });

  it("no borra una pieza que está en un pedido", async () => {
    const used = createDemoStore().read().orders[0].items[0].productId;
    await assert.rejects(repo.remove(used), /pedido/);
  });
});
