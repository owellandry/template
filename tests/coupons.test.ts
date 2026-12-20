import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it } from "node:test";
import {
  couponDiscountCents,
  couponProblem,
  normalizeCode,
  normalizeCoupon,
  type CouponInput,
} from "@/domain/coupon/coupon";
import { quote } from "@/domain/pricing/pricing";
import { product } from "./helpers/fixtures";
import { demoEnv, order, soap } from "./helpers/demo-env";
import { installMemoryStorage, uninstallStorage } from "./helpers/memory-storage";

const input = (overrides: Partial<CouponInput> = {}): CouponInput => ({
  code: " verano 10 ",
  kind: "percent",
  value: 10,
  minSubtotalCents: 0,
  expiresAt: null,
  maxUses: null,
  active: true,
  ...overrides,
});

describe("cupones: dominio", () => {
  it("normaliza el código", () => {
    assert.equal(normalizeCode(" verano 10 "), "VERANO10");
    assert.equal(normalizeCoupon(input(), []).code, "VERANO10");
  });

  it("valida código, tipo, valor y usos", () => {
    assert.throws(() => normalizeCoupon(input({ code: "a" }), []), /código/);
    assert.throws(() => normalizeCoupon(input({ value: 0 }), []), /porcentaje/);
    assert.throws(() => normalizeCoupon(input({ value: 101 }), []), /porcentaje/);
    assert.throws(() => normalizeCoupon(input({ kind: "fixed", value: 0 }), []), /importe/);
    assert.throws(() => normalizeCoupon(input({ maxUses: 0 }), []), /usos/);
    assert.throws(() => normalizeCoupon(input({ expiresAt: "mañana" }), []), /fecha/);
    assert.throws(() => normalizeCoupon(input(), [{ id: "x", code: "VERANO10" }]), /Ya hay/);
    assert.doesNotThrow(() => normalizeCoupon(input({ id: "x" }), [{ id: "x", code: "VERANO10" }]));
  });

  it("calcula el descuento sin pasar del subtotal", () => {
    const pct = { code: "A", kind: "percent" as const, value: 10, minSubtotalCents: 0 };
    assert.equal(couponDiscountCents(pct, 1999), 199);
    const fixed = { code: "B", kind: "fixed" as const, value: 5000, minSubtotalCents: 0 };
    assert.equal(couponDiscountCents(fixed, 3000), 3000);
    assert.equal(couponDiscountCents({ ...pct, value: 100 }, 1234), 1234);
  });

  it("explica por qué no vale", () => {
    const now = new Date("2026-12-20T12:00:00Z");
    const base = { code: "A", kind: "percent" as const, value: 10, minSubtotalCents: 2000 };
    assert.match(couponProblem({ ...base, active: false }, 5000, now) ?? "", /no está activo/);
    assert.match(couponProblem({ ...base, expiresAt: "2026-12-01T00:00:00Z" }, 5000, now) ?? "", /caducado/);
    assert.match(couponProblem({ ...base, maxUses: 2, usedCount: 2 }, 5000, now) ?? "", /todas las veces/);
    assert.match(couponProblem(base, 1500, now) ?? "", /20,00 €/);
    assert.equal(couponProblem({ ...base, maxUses: 2, usedCount: 1 }, 5000, now), null);
  });

  it("el presupuesto aplica el descuento antes del envío", () => {
    const catalog = [product({ priceCents: 5500 })];
    const coupon = { code: "A", kind: "percent" as const, value: 10, minSubtotalCents: 0 };
    const plain = quote(catalog, [{ productId: "p-1", qty: 1 }]);
    assert.equal(plain.shippingCents, 0);
    const result = quote(catalog, [{ productId: "p-1", qty: 1 }], undefined, { coupon });
    assert.equal(result.discountCents, 550);
    // 55 € - 5,50 € = 49,50 €: ya no llega a 50 € y se cobra el envío.
    assert.equal(result.shippingCents, 490);
    assert.equal(result.totalCents, 5500 - 550 + 490);
  });

  it("el presupuesto rechaza un cupón que no vale", () => {
    const coupon = { code: "A", kind: "fixed" as const, value: 100, minSubtotalCents: 99999, active: true };
    assert.throws(() => quote([product()], [{ productId: "p-1", qty: 1 }], undefined, { coupon }), /vale a partir/);
  });
});

describe("cupones: pedido demo", () => {
  let env: ReturnType<typeof demoEnv>;
  beforeEach(() => {
    installMemoryStorage();
    env = demoEnv();
  });
  afterEach(uninstallStorage);

  const seedCoupon = async (overrides: Partial<CouponInput> = {}) => {
    await env.coupons.save(input({ code: "PRUEBA", ...overrides }));
  };

  it("gestiona cupones desde el repositorio", async () => {
    await seedCoupon();
    const found = (await env.coupons.list()).find((c) => c.code === "PRUEBA");
    assert.ok(found);
    await env.coupons.save(input({ id: found.id, code: "PRUEBA", value: 20 }));
    assert.equal((await env.coupons.list()).find((c) => c.id === found.id)?.value, 20);
    await env.coupons.remove(found.id);
    assert.equal((await env.coupons.list()).some((c) => c.id === found.id), false);
  });

  it("comprueba un código con check", async () => {
    await seedCoupon({ minSubtotalCents: 2000 });
    assert.equal((await env.coupons.check("prueba", 2500)).code, "PRUEBA");
    await assert.rejects(env.coupons.check("prueba", 1000), /vale a partir/);
    await assert.rejects(env.coupons.check("nada", 1000), /no existe/);
  });

  it("aplica el cupón en el pedido y cuenta el uso", async () => {
    await seedCoupon({ kind: "fixed", value: 300, maxUses: 1 });
    const placed = await env.orders.place(order([{ productId: soap.id, qty: 2 }], { couponCode: "prueba" }));
    assert.equal(placed.couponCode, "PRUEBA");
    assert.equal(placed.discountCents, 300);
    assert.equal(placed.totalCents, placed.subtotalCents - 300 + placed.shippingCents);
    const used = (await env.coupons.list()).find((c) => c.code === "PRUEBA");
    assert.equal(used?.usedCount, 1);
    await assert.rejects(
      env.orders.place(order([{ productId: soap.id, qty: 1 }], { couponCode: "PRUEBA" })),
      /todas las veces/,
    );
  });

  it("cancelar el pedido devuelve el uso del cupón", async () => {
    await seedCoupon({ maxUses: 1 });
    const placed = await env.orders.place(order([{ productId: soap.id, qty: 1 }], { couponCode: "PRUEBA" }));
    await env.orders.update(placed.id, { status: "cancelado", supplierRef: "" });
    assert.equal((await env.coupons.list()).find((c) => c.code === "PRUEBA")?.usedCount, 0);
  });

  it("rechaza un cupón inexistente o caducado sin crear pedido", async () => {
    await seedCoupon({ code: "VIEJO", expiresAt: "2020-01-01T00:00:00.000Z" });
    const count = (await env.orders.list()).length;
    await assert.rejects(env.orders.place(order([{ productId: soap.id, qty: 1 }], { couponCode: "NOEXISTE" })), /no existe/);
    await assert.rejects(env.orders.place(order([{ productId: soap.id, qty: 1 }], { couponCode: "VIEJO" })), /caducado/);
    assert.equal((await env.orders.list()).length, count);
  });
});
