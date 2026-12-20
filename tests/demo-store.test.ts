import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it } from "node:test";
import { createDemoStore, openStorage } from "@/infrastructure/demo/demo-store";
import { DEMO_VERSION, seedProducts } from "@/infrastructure/demo/seed";
import { DEMO_DB_KEY } from "@/infrastructure/storage-keys";
import { type MemoryStorage, installMemoryStorage, uninstallStorage } from "./helpers/memory-storage";

let storage: MemoryStorage;

beforeEach(() => {
  storage = installMemoryStorage() as MemoryStorage;
});
afterEach(uninstallStorage);

describe("almacén demo", () => {
  it("siembra la base la primera vez y la guarda", () => {
    const db = createDemoStore().read();
    assert.equal(db.products.length, seedProducts.length);
    assert.ok(storage.getItem(DEMO_DB_KEY));
  });

  it("persiste lo que se escribe", () => {
    const store = createDemoStore();
    const db = store.read();
    db.products = [];
    store.write(db);
    assert.equal(createDemoStore().read().products.length, 0);
  });

  it("resiembra si el JSON está roto", () => {
    storage.setItem(DEMO_DB_KEY, "{no json");
    assert.equal(createDemoStore().read().products.length, seedProducts.length);
  });

  it("resiembra si cambia la versión", () => {
    storage.setItem(DEMO_DB_KEY, JSON.stringify({ version: DEMO_VERSION + 1, products: [], orders: [] }));
    assert.equal(createDemoStore().read().products.length, seedProducts.length);
  });

  it("resiembra si faltan listas", () => {
    storage.setItem(DEMO_DB_KEY, JSON.stringify({ version: DEMO_VERSION }));
    assert.equal(createDemoStore().read().orders.length > 0, true);
  });

  it("sin localStorage trabaja en memoria", () => {
    uninstallStorage();
    assert.equal(openStorage(), null);
    const store = createDemoStore();
    const db = store.read();
    db.products = [];
    store.write(db);
    assert.equal(store.read().products.length, 0);
  });

  it("si localStorage falla al escribir, cae a memoria", () => {
    installMemoryStorage({
      ...storage,
      setItem() {
        throw new Error("cuota");
      },
    } as unknown as Storage);
    assert.equal(openStorage(), null);
  });
});
