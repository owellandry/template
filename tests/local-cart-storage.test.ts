import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it } from "node:test";
import { createLocalCartStorage } from "@/infrastructure/cart/local-cart-storage";
import { CART_KEY } from "@/infrastructure/storage-keys";
import { type MemoryStorage, installMemoryStorage, uninstallStorage } from "./helpers/memory-storage";

let storage: MemoryStorage;

beforeEach(() => {
  storage = installMemoryStorage() as MemoryStorage;
});
afterEach(uninstallStorage);

describe("cesta en localStorage", () => {
  it("empieza vacía", () => {
    assert.deepEqual(createLocalCartStorage().load(), []);
  });

  it("guarda y recupera", () => {
    const cart = createLocalCartStorage();
    cart.save([{ productId: "a", qty: 2 }]);
    assert.deepEqual(cart.load(), [{ productId: "a", qty: 2 }]);
  });

  it("descarta líneas inválidas", () => {
    storage.setItem(
      CART_KEY,
      JSON.stringify([
        { productId: "ok", qty: 1 },
        { productId: "cero", qty: 0 },
        { productId: "mucho", qty: 21 },
        { productId: 5, qty: 1 },
        null,
      ]),
    );
    assert.deepEqual(createLocalCartStorage().load(), [{ productId: "ok", qty: 1 }]);
  });

  it("tolera JSON roto o que no es lista", () => {
    storage.setItem(CART_KEY, "{roto");
    assert.deepEqual(createLocalCartStorage().load(), []);
    storage.setItem(CART_KEY, JSON.stringify({ a: 1 }));
    assert.deepEqual(createLocalCartStorage().load(), []);
  });

  it("no revienta si localStorage no existe", () => {
    uninstallStorage();
    const cart = createLocalCartStorage();
    assert.deepEqual(cart.load(), []);
    assert.doesNotThrow(() => cart.save([{ productId: "a", qty: 1 }]));
  });
});
