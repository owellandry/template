import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it } from "node:test";
import type { CheckoutInput } from "@/domain/checkout/checkout";
import { createDemoOrderRepository } from "@/infrastructure/demo/demo-order-repository";
import { createDemoStore } from "@/infrastructure/demo/demo-store";
import { seedProducts } from "@/infrastructure/demo/seed";
import { buyer } from "./helpers/fixtures";
import { installMemoryStorage, uninstallStorage } from "./helpers/memory-storage";

let repo: ReturnType<typeof createDemoOrderRepository>;
const soap = seedProducts.find((p) => p.slug === "jabon-de-oliva");
if (!soap) throw new Error("falta el jabón de la semilla");

const input = (overrides: Record<string, unknown> = {}) =>
  buyer({ items: [{ productId: soap.id, qty: 1 }], ...overrides }) as CheckoutInput;

beforeEach(() => {
  installMemoryStorage();
  repo = createDemoOrderRepository(createDemoStore());
});
afterEach(uninstallStorage);

describe("repositorio demo de pedidos", () => {
  it("lista de más reciente a más antiguo", async () => {
    const orders = await repo.list();
    const dates = orders.map((o) => o.createdAt);
    assert.deepEqual(dates, [...dates].sort().reverse());
  });

  it("crea un pedido con precio del servidor y número consecutivo", async () => {
    const before = await repo.list();
    const order = await repo.place(input());
    assert.equal(order.status, "nuevo");
    assert.equal(order.subtotalCents, 900);
    assert.equal(order.shippingCents, 490);
    assert.equal(order.totalCents, 1390);
    assert.equal(order.customerEmail, "ada@example.com");
    assert.equal(order.items.length, 1);
    assert.match(order.number, /^CL-\d{4}-\d{4}$/);
    const after = await repo.list();
    assert.equal(after.length, before.length + 1);
    const maxBefore = Math.max(...before.map((o) => Number(o.number.slice(-4))));
    assert.equal(Number(order.number.slice(-4)), maxBefore + 1);
  });

  it("rechaza datos de compra inválidos y cesta vacía", async () => {
    await assert.rejects(repo.place(input({ customerEmail: "mal" })), /correo/);
    await assert.rejects(repo.place(input({ items: [] })), /vacía/);
  });

  it("consulta por número y correo, sin distinguir mayúsculas", async () => {
    const order = await repo.place(input());
    const found = await repo.lookup(order.number.toLowerCase(), " ADA@example.com ");
    assert.equal(found?.number, order.number);
    assert.equal(found?.totalCents, 1390);
    assert.deepEqual(found?.items, [{ name: soap.name, qty: 1 }]);
    assert.ok(found && !("customerEmail" in found));
  });

  it("no revela el pedido con otro correo", async () => {
    const order = await repo.place(input());
    assert.equal(await repo.lookup(order.number, "otra@example.com"), null);
  });

  it("actualiza estado y referencia (recortada)", async () => {
    const order = await repo.place(input());
    await repo.update(order.id, { status: "pagado", supplierRef: `  ${"x".repeat(100)}` });
    const updated = (await repo.list()).find((o) => o.id === order.id);
    assert.equal(updated?.status, "pagado");
    assert.equal(updated?.supplierRef.length, 80);
  });

  it("falla al actualizar un pedido inexistente", async () => {
    await assert.rejects(repo.update("nada", { status: "pagado", supplierRef: "" }), /ya no está/);
  });
});
