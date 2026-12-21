import assert from "node:assert/strict";
import { beforeEach, describe, it } from "node:test";
import { createRepositoryBackup } from "@/application/backup/repository-backup";
import { BACKUP_FORMAT, BACKUP_VERSION, backupFileName, buildBackup, parseBackup, serializeBackup } from "@/domain/backup/backup";
import { defaultTheme } from "@/domain/theme/theme";
import { createDemoBackupRepository } from "@/infrastructure/demo/demo-backup";
import { createDemoCouponRepository } from "@/infrastructure/demo/demo-coupon-repository";
import { createDemoOrderRepository } from "@/infrastructure/demo/demo-order-repository";
import { createDemoProductRepository } from "@/infrastructure/demo/demo-product-repository";
import { createDemoSettingsRepository } from "@/infrastructure/demo/demo-settings-repository";
import { createDemoStore } from "@/infrastructure/demo/demo-store";
import { createDemoSupplierRepository } from "@/infrastructure/demo/demo-supplier-repository";
import { freshDb } from "@/infrastructure/demo/seed";
import { installMemoryStorage, MemoryStorage } from "./helpers/memory-storage";

const NOW = new Date("2026-12-20T10:00:00.000Z");

function sample() {
  const db = freshDb("ejemplo");
  return buildBackup(
    { products: db.products, suppliers: db.suppliers, coupons: db.coupons, settings: db.settings, orders: db.orders },
    "demo",
    NOW,
  );
}

describe("respaldo: serializar y validar", () => {
  it("ida y vuelta sin perder nada", () => {
    const backup = sample();
    const parsed = parseBackup(serializeBackup(backup));
    assert.ok(parsed.ok);
    if (!parsed.ok) return;
    assert.equal(parsed.backup.format, BACKUP_FORMAT);
    assert.equal(parsed.backup.version, BACKUP_VERSION);
    assert.deepEqual(parsed.backup.data.products, backup.data.products.map((product) => ({ ...product, archived: false })));
    assert.equal(parsed.preview.products, 8);
    assert.equal(parsed.preview.suppliers, 3);
    assert.equal(parsed.preview.coupons, 1);
    assert.equal(parsed.preview.orders, 4);
    assert.deepEqual(parsed.preview.warnings, []);
  });

  it("rechaza lo que no es un respaldo", () => {
    assert.match((parseBackup("{roto") as { problem: string }).problem, /JSON/);
    assert.match((parseBackup("[]") as { problem: string }).problem, /no es un respaldo/);
    assert.match((parseBackup(JSON.stringify({ format: "otro" })) as { problem: string }).problem, /no es un respaldo/);
    assert.match((parseBackup(JSON.stringify({ format: BACKUP_FORMAT })) as { problem: string }).problem, /versión/);
    assert.match((parseBackup(JSON.stringify({ format: BACKUP_FORMAT, version: 1 })) as { problem: string }).problem, /datos/);
  });

  it("rechaza versiones futuras con un mensaje claro", () => {
    const text = JSON.stringify({ ...sample(), version: BACKUP_VERSION + 1 });
    assert.match((parseBackup(text) as { problem: string }).problem, /más nueva/);
  });

  it("rechaza piezas, proveedores, cupones y pedidos mal formados", () => {
    const base = sample();
    const bad = (patch: Record<string, unknown>) =>
      parseBackup(JSON.stringify({ ...base, data: { ...base.data, ...patch } })) as { ok: boolean; problem: string };
    assert.match(bad({ products: [{ id: "x" }] }).problem, /id, nombre o proveedor/);
    assert.match(bad({ products: "no" }).problem, /lista/);
    assert.match(bad({ suppliers: [{}] }).problem, /id o nombre/);
    assert.match(bad({ coupons: [{ id: "1", code: "A", kind: "raro" }] }).problem, /tipo desconocido/);
    assert.match(bad({ orders: [{ id: "1" }] }).problem, /número o líneas/);
    assert.match(bad({ products: [{ id: "x", name: "A", supplierId: "s", priceCents: "caro", costCents: 1 }] }).problem, /precio/);
  });

  it("migra piezas antiguas (sin fotos, stock, variantes ni archivo) y pedidos sin los campos de la Fase 2", () => {
    const text = JSON.stringify({
      format: BACKUP_FORMAT,
      version: 1,
      exportedAt: NOW.toISOString(),
      data: {
        products: [{ id: "p", supplierId: "s", name: "Vieja", imageUrl: "https://x.example/a.png", priceCents: 1000, costCents: 400, slug: "vieja" }],
        suppliers: [{ id: "s", name: "Taller" }],
        orders: [{ id: "o", number: "CL-1", items: [{ id: "i", productId: "p", qty: 1 }] }],
        settings: { cardEnabled: true, theme: { version: 1, header: "minimal" } },
      },
    });
    const parsed = parseBackup(text);
    assert.ok(parsed.ok);
    if (!parsed.ok) return;
    const [product] = parsed.backup.data.products;
    assert.deepEqual(product?.images, ["https://x.example/a.png"]);
    assert.equal(product?.stock, null);
    assert.deepEqual(product?.variants, []);
    assert.equal(product?.archived, false);
    assert.equal(parsed.backup.data.orders[0]?.items[0]?.variantId, null);
    assert.equal(parsed.backup.data.orders[0]?.shippingMethod, "envio");
    assert.equal(parsed.backup.data.settings.cardEnabled, true);
    assert.equal(parsed.backup.data.settings.theme?.header, "minimal");
    assert.equal(parsed.backup.data.settings.shipping.pickupEnabled, false);
  });

  it("avisa de proveedores que faltan y de slugs repetidos, sin impedir la importación", () => {
    const base = sample();
    const dup = base.data.products[0];
    assert.ok(dup);
    const text = JSON.stringify({
      ...base,
      data: { ...base.data, suppliers: [], products: [dup, { ...dup, id: "otro" }] },
    });
    const parsed = parseBackup(text);
    assert.ok(parsed.ok);
    if (!parsed.ok) return;
    assert.equal(parsed.preview.warnings.length, 2);
  });

  it("nombra el archivo con la fecha", () => {
    assert.equal(backupFileName(NOW), "casa-lote-respaldo-2026-12-20.json");
  });
});

describe("respaldo: demo", () => {
  beforeEach(() => {
    installMemoryStorage(new MemoryStorage());
  });

  it("exportar y volver a importar deja la demo igual", async () => {
    const store = createDemoStore();
    const repo = createDemoBackupRepository(store, () => NOW);
    const original = await repo.export();
    const products = createDemoProductRepository(store);
    const [first] = await products.list();
    assert.ok(first);
    await products.remove(first.id).catch(() => undefined);
    store.write({ ...store.read(), orders: [], coupons: [] });

    const parsed = parseBackup(serializeBackup(original));
    assert.ok(parsed.ok);
    if (!parsed.ok) return;
    const report = await repo.import(parsed.backup);
    assert.equal(report.mode, "replace");
    assert.equal(report.products, 8);
    assert.equal(store.read().orders.length, 4);
    assert.equal(store.read().coupons.length, 1);
    assert.equal(store.read().products.length, 8);
  });

  it("conserva el tema en los ajustes", async () => {
    const store = createDemoStore();
    const repo = createDemoBackupRepository(store, () => NOW);
    const backup = await repo.export();
    backup.data.settings.theme = { ...defaultTheme(), header: "centrado" };
    await repo.import(backup);
    assert.equal(store.read().settings.theme?.header, "centrado");
  });
});

describe("respaldo: repositorios (Supabase)", () => {
  beforeEach(() => {
    installMemoryStorage(new MemoryStorage());
  });

  function sources() {
    const store = createDemoStore();
    return {
      store,
      sources: {
        products: createDemoProductRepository(store),
        suppliers: createDemoSupplierRepository(store),
        coupons: createDemoCouponRepository(store),
        orders: createDemoOrderRepository(store),
        settings: createDemoSettingsRepository(store),
      },
    };
  }

  it("importa con upsert, no toca los pedidos y avisa de lo que no pudo", async () => {
    const origin = sources();
    const exported = await createRepositoryBackup(origin.sources, "supabase", () => NOW).export();
    assert.equal(exported.source, "supabase");
    assert.equal(exported.data.orders.length, 4);

    // El destino ya tiene datos distintos: el upsert por id los actualiza.
    const target = sources();
    const [piece] = await target.sources.products.list();
    assert.ok(piece);
    await target.sources.products.save({ ...piece, name: "Nombre cambiado" });
    const ordersBefore = (await target.sources.orders.list()).length;

    const withBadProduct = structuredClone(exported);
    withBadProduct.data.products.push({ ...piece, id: "sin-proveedor", slug: "x", supplierId: "no-existe" });
    const report = await createRepositoryBackup(target.sources, "supabase", () => NOW).import(withBadProduct);

    assert.equal(report.mode, "merge");
    assert.equal(report.products, 8);
    assert.equal(report.ordersSkipped, 4);
    assert.equal(report.settings, true);
    assert.equal(report.skipped.length, 1);
    assert.match(report.skipped[0] ?? "", /sin-proveedor|Pieza/);
    assert.equal((await target.sources.orders.list()).length, ordersBefore);
    assert.equal((await target.sources.products.list()).find((p) => p.id === piece.id)?.name, exported.data.products.find((p) => p.id === piece.id)?.name);
  });
});
