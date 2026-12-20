import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it } from "node:test";
import { createIdListStore } from "@/infrastructure/storefront/id-list-store";
import { installMemoryStorage, uninstallStorage } from "./helpers/memory-storage";

beforeEach(() => installMemoryStorage());
afterEach(uninstallStorage);

describe("listas de ids en localStorage", () => {
  it("favoritos: alterna y persiste", () => {
    const store = createIdListStore("fav", { max: 3, newestFirst: true });
    store.toggle("a");
    store.toggle("b");
    assert.deepEqual(store.get(), ["b", "a"]);
    store.toggle("a");
    assert.equal(store.has("a"), false);
    assert.deepEqual(createIdListStore("fav", { max: 3, newestFirst: true }).get(), ["b"]);
  });

  it("vistos: el último primero, sin repetir y con tope", () => {
    const store = createIdListStore("recent", { max: 3, newestFirst: true });
    for (const id of ["a", "b", "c", "d", "b"]) store.add(id);
    assert.deepEqual(store.get(), ["b", "d", "c"]);
  });

  it("avisa a quien escucha y deja de avisar al darse de baja", () => {
    const store = createIdListStore("x", { max: 5, newestFirst: false });
    let calls = 0;
    const off = store.subscribe(() => {
      calls += 1;
    });
    store.add("a");
    store.add("b");
    assert.deepEqual(store.get(), ["a", "b"]);
    off();
    store.remove("a");
    assert.equal(calls, 2);
  });

  it("tolera datos rotos", () => {
    localStorage.setItem("roto", "{no json");
    assert.deepEqual(createIdListStore("roto", { max: 3, newestFirst: true }).get(), []);
    localStorage.setItem("mezcla", JSON.stringify(["a", 3, null, "b"]));
    assert.deepEqual(createIdListStore("mezcla", { max: 3, newestFirst: true }).get(), ["a", "b"]);
  });
});
