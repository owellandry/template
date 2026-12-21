import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it } from "node:test";
import { createDemoStore, openStorage } from "@/infrastructure/demo/demo-store";
import { seedProducts, seedSuppliers } from "@/infrastructure/demo/seed";
import {
  createDemoSupplierOps,
  createDemoSupplierPortal,
  DEMO_SUPPLIER_EMAIL,
} from "@/infrastructure/supplier-portal/demo-supplier-portal";
import { demoPassword } from "@/domain/shared/brand";
import { diffStock, parseStockCsv } from "@/domain/supplier/stock-feed";
import { installMemoryStorage, uninstallStorage } from "./helpers/memory-storage";

const own = seedSuppliers[0];
const other = seedSuppliers[1];
if (!own || !other) throw new Error("La semilla necesita dos proveedores.");

let store: ReturnType<typeof createDemoStore>;
let portal: ReturnType<typeof createDemoSupplierPortal>;
let ops: ReturnType<typeof createDemoSupplierOps>;

beforeEach(() => {
  installMemoryStorage();
  store = createDemoStore();
  portal = createDemoSupplierPortal(store, openStorage());
  ops = createDemoSupplierOps(store, openStorage());
});
afterEach(uninstallStorage);

describe("portal de proveedor (demo)", () => {
  it("exige la clave de la demo y una cuenta vinculada", async () => {
    await assert.rejects(portal.signIn(DEMO_SUPPLIER_EMAIL, "mal"), /clave/);
    await assert.rejects(portal.signIn("nadie@example.com", demoPassword), /vinculada/);
    assert.equal(await portal.currentSession(), null);
    const session = await portal.signIn(DEMO_SUPPLIER_EMAIL, demoPassword);
    assert.equal(session.supplierId, own.id);
    assert.equal((await portal.currentSession())?.supplierName, own.name);
    await portal.signOut();
    assert.equal(await portal.currentSession(), null);
    await assert.rejects(portal.listItems(), /sesión/);
  });

  it("solo lista y edita las piezas de su proveedor, sin tocar el precio de venta", async () => {
    await portal.signIn(DEMO_SUPPLIER_EMAIL, demoPassword);
    const items = await portal.listItems();
    assert.ok(items.length > 0);
    const ownProductIds = new Set(seedProducts.filter((p) => p.supplierId === own.id).map((p) => p.id));
    assert.ok(items.every((item) => ownProductIds.has(item.productId)));

    const target = items[0];
    assert.ok(target);
    const before = store.read().products.find((p) => p.id === target.productId);
    const priceBefore = before?.priceCents;
    await portal.updateItem({ kind: target.kind, id: target.id, stock: 7, costCents: 1234, leadDays: 9 });
    const after = store.read().products.find((p) => p.id === target.productId);
    assert.equal(after?.priceCents, priceBefore);
    assert.equal(after?.leadDays, 9);
    if (target.kind === "product") {
      assert.equal(after?.stock, 7);
      assert.equal(after?.costCents, 1234);
    }

    const foreign = seedProducts.find((p) => p.supplierId === other.id && p.variants.length === 0);
    assert.ok(foreign);
    await assert.rejects(portal.updateItem({ kind: "product", id: foreign.id, stock: 1, costCents: 1, leadDays: 1 }), /no es tuya/);
    await assert.rejects(portal.updateItem({ kind: "product", id: target.id, stock: -1, costCents: 1, leadDays: 1 }), /stock/);
  });

  it("los pedidos del proveedor no traen líneas de otros ni importes", async () => {
    await portal.signIn(DEMO_SUPPLIER_EMAIL, demoPassword);
    const orders = await portal.listOrders();
    const text = JSON.stringify(orders);
    assert.ok(!text.includes("unitPriceCents"));
    assert.ok(!text.includes("customerEmail"));
    for (const order of orders) assert.ok(order.items.length > 0);
  });
});

describe("operaciones del admin sobre proveedores (demo)", () => {
  it("vincula y desvincula cuentas", async () => {
    await ops.linkAccount("  Nuevo@Taller.example ", other.id);
    const accounts = await ops.listAccounts(other.id);
    assert.deepEqual(accounts.map((a) => a.email), ["nuevo@taller.example"]);
    const session = await portal.signIn("nuevo@taller.example", demoPassword);
    assert.equal(session.supplierId, other.id);
    await ops.unlinkAccount(accounts[0]?.id ?? "");
    assert.equal((await ops.listAccounts(other.id)).length, 0);
    await assert.rejects(ops.linkAccount("sin-arroba", other.id), /correo/);
  });

  it("guarda el feed solo si es https y aplica el diff de un CSV", async () => {
    await assert.rejects(ops.saveFeed(own.id, "http://x.example/f.csv", true), /https/);
    await ops.saveFeed(own.id, "https://x.example/f.csv", true);
    assert.equal((await ops.getFeed(own.id))?.url, "https://x.example/f.csv");
    await ops.removeFeed(own.id);
    assert.equal(await ops.getFeed(own.id), null);

    const targets = await ops.stockTargets(own.id);
    const first = targets[0];
    assert.ok(first);
    const diff = diffStock(targets, parseStockCsv(`${first.sku};${(first.stock ?? 0) + 5};`).rows);
    assert.equal(diff.changes.length, 1);
    assert.equal(await ops.applyStock(own.id, diff.changes), 1);
    const refreshed = (await ops.stockTargets(own.id)).find((t) => t.id === first.id);
    assert.equal(refreshed?.stock, (first.stock ?? 0) + 5);
    // No toca piezas de otro proveedor aunque lleguen en la lista.
    assert.equal(await ops.applyStock(other.id, diff.changes), 0);
  });
});
