import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it } from "node:test";
import { demoEnv, earrings, lamp, order, soap } from "./helpers/demo-env";
import { installMemoryStorage, uninstallStorage } from "./helpers/memory-storage";

let env: ReturnType<typeof demoEnv>;
beforeEach(() => {
  installMemoryStorage();
  env = demoEnv();
});
afterEach(uninstallStorage);

const small = earrings.variants[0];

describe("stock real en el pedido demo", () => {
  it("descuenta al crear el pedido", async () => {
    const before = env.stockOf(soap.id) ?? 0;
    await env.orders.place(order([{ productId: soap.id, qty: 3 }]));
    assert.equal(env.stockOf(soap.id), before - 3);
  });

  it("no vende más de lo que hay y no toca nada", async () => {
    const before = env.stockOf(lamp.id) ?? 0;
    await assert.rejects(env.orders.place(order([{ productId: lamp.id, qty: before + 1 }])), /Solo quedan/);
    assert.equal(env.stockOf(lamp.id), before);
  });

  it("al agotar, la siguiente compra falla con mensaje claro", async () => {
    const all = env.stockOf(lamp.id) ?? 0;
    await env.orders.place(order([{ productId: lamp.id, qty: all }]));
    assert.equal(env.stockOf(lamp.id), 0);
    await assert.rejects(env.orders.place(order([{ productId: lamp.id, qty: 1 }])), /se ha agotado/);
  });

  it("no deja sobrevender con dos líneas de la misma pieza", async () => {
    const all = env.stockOf(lamp.id) ?? 0;
    await assert.rejects(
      env.orders.place(
        order([
          { productId: lamp.id, qty: all },
          { productId: lamp.id, qty: 1 },
        ]),
      ),
      /Solo quedan|agotado/,
    );
    assert.equal(env.stockOf(lamp.id), all);
  });

  it("cancelar devuelve el stock, y reabrir lo vuelve a gastar", async () => {
    const before = env.stockOf(soap.id) ?? 0;
    const placed = await env.orders.place(order([{ productId: soap.id, qty: 2 }]));
    await env.orders.update(placed.id, { status: "cancelado", supplierRef: "" });
    assert.equal(env.stockOf(soap.id), before);
    await env.orders.update(placed.id, { status: "nuevo", supplierRef: "" });
    assert.equal(env.stockOf(soap.id), before - 2);
  });

  it("no reabre un pedido cancelado si ya no hay stock", async () => {
    const all = env.stockOf(lamp.id) ?? 0;
    const first = await env.orders.place(order([{ productId: lamp.id, qty: all }]));
    await env.orders.update(first.id, { status: "cancelado", supplierRef: "" });
    await env.orders.place(order([{ productId: lamp.id, qty: all }]));
    await assert.rejects(env.orders.update(first.id, { status: "nuevo", supplierRef: "" }), /agotado|Solo quedan/);
  });
});

describe("variantes en el pedido demo", () => {
  it("guarda la variante, su precio y descuenta su stock", async () => {
    const before = env.variantStock(earrings.id, small.id) ?? 0;
    const placed = await env.orders.place(order([{ productId: earrings.id, variantId: small.id, qty: 2 }]));
    assert.equal(placed.items[0].variantId, small.id);
    assert.equal(placed.items[0].variantLabel, "Pequeño · Latón");
    assert.equal(placed.items[0].supplierSku, "BL-PEND-P");
    assert.equal(placed.subtotalCents, small.priceCents * 2);
    assert.equal(env.variantStock(earrings.id, small.id), before - 2);
  });

  it("exige variante y rechaza una que no existe", async () => {
    await assert.rejects(env.orders.place(order([{ productId: earrings.id, qty: 1 }])), /Elige talla y color/);
    await assert.rejects(env.orders.place(order([{ productId: earrings.id, variantId: "nada", qty: 1 }])), /ya no está/);
  });

  it("cancelar devuelve el stock de la variante", async () => {
    const before = env.variantStock(earrings.id, small.id) ?? 0;
    const placed = await env.orders.place(order([{ productId: earrings.id, variantId: small.id, qty: 1 }]));
    await env.orders.update(placed.id, { status: "cancelado", supplierRef: "" });
    assert.equal(env.variantStock(earrings.id, small.id), before);
  });

  it("guarda variantes y stock desde el repositorio de piezas", async () => {
    await env.products.save({
      supplierId: lamp.supplierId,
      name: "Camiseta lisa",
      description: "Camiseta de algodón, corte recto.",
      category: "Textil",
      imageUrl: "",
      images: ["https://x.test/a.png", "https://x.test/b.png"],
      motif: "bag",
      swatch: "#112233",
      supplierSku: "CAMI",
      costCents: 500,
      priceCents: 1500,
      leadDays: 4,
      supplierStock: "disponible",
      active: true,
      featured: false,
      variants: [{ size: "M", color: "Blanco", supplierSku: "", costCents: 500, priceCents: 1500, stock: 4 }],
    });
    const saved = env.store.read().products.find((p) => p.name === "Camiseta lisa");
    assert.ok(saved?.variants[0].id);
    assert.equal(saved?.images.length, 2);
    assert.equal(saved?.imageUrl, "https://x.test/a.png");
  });
});
