import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it } from "node:test";
import { migrateDemoDb } from "@/infrastructure/demo/demo-migrate";
import { createDemoStore } from "@/infrastructure/demo/demo-store";
import { DEMO_VERSION, seedProducts } from "@/infrastructure/demo/seed";
import { DEMO_DB_KEY } from "@/infrastructure/storage-keys";
import { installMemoryStorage, uninstallStorage } from "./helpers/memory-storage";

// Forma de la base demo antes de la Fase 2 (versión 1).
const legacy = () => ({
  version: 1,
  suppliers: [],
  products: [
    {
      id: "p1",
      supplierId: "s1",
      name: "Taza",
      slug: "taza",
      description: "Una taza.",
      category: "Hogar",
      imageUrl: "https://x.test/a.png",
      motif: "cup",
      swatch: "#aabbcc",
      supplierSku: "T",
      costCents: 100,
      priceCents: 500,
      leadDays: 3,
      supplierStock: "disponible",
      active: true,
      featured: false,
      createdAt: "2026-12-01T00:00:00Z",
    },
  ],
  orders: [
    {
      id: "o1",
      number: "CL-2612-1001",
      status: "entregado",
      customerEmail: "a@b.co",
      subtotalCents: 500,
      shippingCents: 490,
      totalCents: 990,
      costCents: 100,
      items: [{ id: "i1", productId: "p1", supplierId: "s1", name: "Taza", supplierSku: "T", qty: 1, unitPriceCents: 500, unitCostCents: 100 }],
    },
  ],
});

describe("migración de la base demo", () => {
  beforeEach(() => installMemoryStorage());
  afterEach(uninstallStorage);

  it("sube la versión 1 sin perder datos", () => {
    const db = migrateDemoDb(legacy());
    assert.ok(db);
    assert.equal(db.version, DEMO_VERSION);
    assert.deepEqual(db.products[0].images, ["https://x.test/a.png"]);
    assert.equal(db.products[0].stock, null);
    assert.deepEqual(db.products[0].variants, []);
    assert.equal(db.products[0].name, "Taza");
    assert.equal(db.orders[0].discountCents, 0);
    assert.equal(db.orders[0].couponCode, "");
    assert.equal(db.orders[0].returnRequest, null);
    assert.equal(db.orders[0].items[0].variantId, null);
    assert.deepEqual(db.coupons, []);
    assert.equal(db.settings.cardEnabled, false);
    assert.equal(db.settings.shipping.zones.peninsula.priceCents, 490);
  });

  it("no reconoce versiones futuras ni datos rotos", () => {
    assert.equal(migrateDemoDb({ ...legacy(), version: 99 }), null);
    assert.equal(migrateDemoDb({ version: 1 }), null);
    assert.equal(migrateDemoDb("hola"), null);
  });

  it("el almacén migra una base v1 guardada y la reescribe", () => {
    localStorage.setItem(DEMO_DB_KEY, JSON.stringify(legacy()));
    const db = createDemoStore().read();
    assert.equal(db.products.length, 1);
    assert.equal(db.products[0].images.length, 1);
    const stored = JSON.parse(localStorage.getItem(DEMO_DB_KEY) ?? "{}") as { version: number };
    assert.equal(stored.version, DEMO_VERSION);
  });

  it("una base nueva trae stock, variantes y un cupón de ejemplo", () => {
    const db = createDemoStore().read();
    assert.equal(db.products.length, seedProducts.length);
    assert.ok(db.products.some((product) => product.variants.length > 0));
    assert.ok(db.coupons.length > 0);
  });
});
