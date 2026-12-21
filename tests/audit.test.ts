import assert from "node:assert/strict";
import { beforeEach, describe, it } from "node:test";
import { buildEntry, diffEntities, filterAudit, shortValue } from "@/domain/audit/audit";
import type { Coupon, CouponInput } from "@/domain/coupon/coupon";
import type { Product, ProductInput } from "@/domain/product/product";
import type { Supplier, SupplierInput } from "@/domain/supplier/supplier";
import type { CouponRepository } from "@/application/ports/coupon-repository";
import type { ProductRepository } from "@/application/ports/product-repository";
import type { SupplierRepository } from "@/application/ports/supplier-repository";
import { archiveInput } from "@/domain/product/bulk";
import { auditedSettings, createDemoAuditLog, demoActor, withAudit } from "@/infrastructure/demo/demo-audit";
import { createDemoCouponRepository } from "@/infrastructure/demo/demo-coupon-repository";
import { createDemoProductRepository } from "@/infrastructure/demo/demo-product-repository";
import { createDemoSettingsRepository } from "@/infrastructure/demo/demo-settings-repository";
import { createDemoStore } from "@/infrastructure/demo/demo-store";
import { createDemoSupplierRepository } from "@/infrastructure/demo/demo-supplier-repository";
import { ADMIN_SESSION_KEY, AUDIT_KEY } from "@/infrastructure/storage-keys";
import { productInput, supplierInput } from "./helpers/fixtures";
import { installMemoryStorage, MemoryStorage } from "./helpers/memory-storage";

const NOW = new Date("2026-12-20T10:00:00.000Z");

describe("auditoría: dominio", () => {
  it("resume los cambios como [antes, después] y recorta valores largos", () => {
    const diff = diffEntities({ name: "A", price: 1, same: "x", createdAt: "a" }, { name: "B", price: 1, same: "x", createdAt: "b" });
    assert.deepEqual(diff, { name: ["A", "B"] });
    assert.equal(shortValue("x".repeat(200)).length, 80);
    assert.equal(shortValue(null), "—");
    assert.equal(shortValue({ a: 1 }), '{"a":1}');
  });

  it("en altas y bajas guarda los valores sin ruido", () => {
    assert.deepEqual(diffEntities(null, { id: "1", name: "A", description: "larga", price: 5 }), { name: "A", price: "5" });
    assert.deepEqual(diffEntities({ id: "1", name: "A" }, null), { name: "A" });
  });

  it("cuenta las variantes en vez de volcarlas", () => {
    const diff = diffEntities({ variants: [1] }, { variants: [1, 2] });
    assert.deepEqual(diff, { variants: ["1", "2"] });
  });

  it("filtra por entidad, acción, quién y fechas, y ordena de más reciente a más antiguo", () => {
    const make = (at: string, entity: "product" | "coupon", action: "create" | "update", actor: string) =>
      buildEntry({ actor, action, entity, entityId: "1", label: "x", before: null, after: null, now: new Date(at), id: at });
    const entries = [
      make("2026-12-01T10:00:00.000Z", "product", "create", "ana@example.com"),
      make("2026-12-10T10:00:00.000Z", "coupon", "update", "luis@example.com"),
      make("2026-12-20T10:00:00.000Z", "product", "update", "ana@example.com"),
    ];
    assert.deepEqual(filterAudit(entries, {}).map((e) => e.id.slice(8, 10)), ["20", "10", "01"]);
    assert.equal(filterAudit(entries, { entity: "product" }).length, 2);
    assert.equal(filterAudit(entries, { action: "update", actor: "ANA" }).length, 1);
    assert.equal(filterAudit(entries, { from: "2026-12-05", to: "2026-12-15" }).length, 1);
  });
});

describe("auditoría: demo", () => {
  let storage: MemoryStorage;
  beforeEach(() => {
    storage = new MemoryStorage();
    installMemoryStorage(storage);
    storage.setItem(ADMIN_SESSION_KEY, "ana@example.com");
  });

  function setup() {
    const store = createDemoStore();
    const log = createDemoAuditLog(storage);
    const actor = demoActor(storage);
    return {
      store,
      log,
      products: withAudit<Product, ProductInput, ProductRepository>(createDemoProductRepository(store), "product", (i) => i.name, log, actor, () => NOW),
      suppliers: withAudit<Supplier, SupplierInput, SupplierRepository>(createDemoSupplierRepository(store), "supplier", (i) => i.name, log, actor, () => NOW),
      coupons: withAudit<Coupon, CouponInput, CouponRepository>(createDemoCouponRepository(store), "coupon", (i) => i.code, log, actor, () => NOW),
      settings: auditedSettings(createDemoSettingsRepository(store), log, actor, () => NOW),
    };
  }

  it("registra altas, cambios y bajas de piezas con quién y qué", async () => {
    const { products, log } = setup();
    await products.save(productInput({ name: "Pieza nueva", supplierSku: "NUEVA-1" }));
    const created = log.read()[0];
    assert.equal(created?.action, "create");
    assert.equal(created?.entity, "product");
    assert.equal(created?.label, "Pieza nueva");
    assert.equal(created?.actor, "ana@example.com");
    assert.equal(created?.at, NOW.toISOString());

    const saved = (await products.list()).find((p) => p.name === "Pieza nueva");
    assert.ok(saved);
    await products.save({ ...productInput({ name: "Pieza nueva", supplierSku: "NUEVA-1", priceCents: 3000 }), id: saved.id });
    const updated = log.read()[0];
    assert.equal(updated?.action, "update");
    assert.deepEqual(updated?.diff.priceCents, ["2400", "3000"]);

    await products.save(archiveInput((await products.list()).find((p) => p.id === saved.id) as Product, true));
    assert.equal(log.read()[0]?.diff.archived?.[1], "true");

    await products.remove(saved.id);
    assert.equal(log.read()[0]?.action, "delete");
    assert.equal(log.read().length, 4);
  });

  it("registra proveedores, cupones y ajustes, y no apunta lo que no cambia", async () => {
    const { suppliers, coupons, settings, log } = setup();
    await suppliers.save(supplierInput({ name: "Taller Nuevo" }));
    assert.equal(log.read()[0]?.entity, "supplier");
    await coupons.save({ code: "HOLA5", kind: "percent", value: 5, minSubtotalCents: 0, expiresAt: null, maxUses: null, active: true });
    assert.equal(log.read()[0]?.label, "HOLA5");

    const current = await settings.load();
    await settings.save(current);
    assert.equal(log.read().length, 2, "guardar sin cambios no deja rastro");
    await settings.save({ ...current, cardEnabled: true });
    assert.equal(log.read()[0]?.entity, "settings");
    assert.deepEqual(log.read()[0]?.diff.cardEnabled, ["false", "true"]);
  });

  it("un guardado que falla no deja rastro", async () => {
    const { products, log } = setup();
    await assert.rejects(() => products.save(productInput({ name: "x" })));
    assert.equal(log.read().length, 0);
  });

  it("persiste en localStorage, ignora datos rotos y se puede vaciar", async () => {
    const { products, log } = setup();
    await products.save(productInput());
    assert.equal(JSON.parse(storage.getItem(AUDIT_KEY) ?? "[]").length, 1);
    storage.setItem(AUDIT_KEY, JSON.stringify([{ raro: true }, ...log.read()]));
    assert.equal(log.read().length, 1);
    storage.setItem(AUDIT_KEY, "{roto");
    assert.deepEqual(log.read(), []);
    log.clear();
    assert.deepEqual(log.read(), []);
  });

  it("guarda como mucho 500 entradas", () => {
    const { log } = setup();
    for (let i = 0; i < 520; i += 1) {
      log.record(buildEntry({ actor: "a", action: "create", entity: "coupon", entityId: String(i), label: String(i), before: null, after: null, now: NOW }));
    }
    assert.equal(log.read().length, 500);
    assert.equal(log.read()[0]?.entityId, "519");
  });

  it("funciona sin localStorage (en memoria)", () => {
    const log = createDemoAuditLog(null);
    log.record(buildEntry({ actor: "a", action: "create", entity: "coupon", entityId: "1", label: "x", before: null, after: null, now: NOW }));
    assert.equal(log.read().length, 1);
    assert.equal(demoActor(null)(), "demo");
  });
});
