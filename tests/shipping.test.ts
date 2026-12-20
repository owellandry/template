import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it } from "node:test";
import { quote } from "@/domain/pricing/pricing";
import {
  defaultShippingConfig,
  parseShippingConfig,
  pickupRate,
  resolveRate,
  shippingConfigProblem,
  shippingForRate,
  zoneForPostalCode,
} from "@/domain/shipping/shipping";
import { product } from "./helpers/fixtures";
import { demoEnv, order, soap } from "./helpers/demo-env";
import { installMemoryStorage, uninstallStorage } from "./helpers/memory-storage";

const base = { shippingCents: 490, freeShippingFromCents: 5000 };
const config = () => defaultShippingConfig(base);

describe("zonas de envío", () => {
  it("saca la zona del código postal", () => {
    assert.equal(zoneForPostalCode("24001"), "peninsula");
    assert.equal(zoneForPostalCode("07001"), "baleares");
    assert.equal(zoneForPostalCode("35500"), "canarias");
    assert.equal(zoneForPostalCode("38001"), "canarias");
    assert.equal(zoneForPostalCode("51001"), "ceuta_melilla");
    assert.equal(zoneForPostalCode("52001"), "ceuta_melilla");
    assert.equal(zoneForPostalCode(""), "peninsula");
  });

  it("España se reconoce sin tildes ni mayúsculas", () => {
    for (const country of ["España", "ESPANA", " spain ", ""]) {
      assert.equal(resolveRate(config(), { country, postalCode: "28001" })?.zone, "peninsula");
    }
  });

  it("resuelve la tarifa de cada zona", () => {
    const cfg = config();
    assert.equal(resolveRate(cfg, { country: "España", postalCode: "07001" })?.priceCents, 990);
    assert.equal(resolveRate(cfg, { country: "España", postalCode: "35001" })?.priceCents, 1490);
    assert.equal(resolveRate(cfg, { country: "España", postalCode: "52001" })?.freeFromCents, null);
  });

  it("países: por nombre y sin tildes; los que no están no se sirven", () => {
    const cfg = config();
    assert.equal(resolveRate(cfg, { country: "portugal", postalCode: "4000" })?.zone, "pais");
    assert.equal(resolveRate(cfg, { country: "Japón", postalCode: "100" }), null);
  });

  it("una zona desactivada no se sirve", () => {
    const cfg = config();
    cfg.zones.canarias.enabled = false;
    assert.equal(resolveRate(cfg, { country: "España", postalCode: "35001" }), null);
  });

  it("gratis a partir del umbral de cada zona, o nunca", () => {
    const cfg = config();
    const peninsula = resolveRate(cfg, { country: "España", postalCode: "28001" });
    const canarias = resolveRate(cfg, { country: "España", postalCode: "35001" });
    assert.ok(peninsula && canarias);
    assert.equal(shippingForRate(peninsula, 4999), 490);
    assert.equal(shippingForRate(peninsula, 5000), 0);
    assert.equal(shippingForRate(canarias, 999999), 1490);
    assert.equal(shippingForRate(canarias, 0), 0);
  });

  it("la recogida solo existe si está activada", () => {
    const cfg = config();
    assert.equal(pickupRate(cfg), null);
    cfg.pickupEnabled = true;
    assert.equal(pickupRate(cfg)?.priceCents, 0);
  });

  it("completa una configuración guardada a medias", () => {
    const parsed = parseShippingConfig({ zones: { canarias: { priceCents: 2000 } }, pickupEnabled: true }, base);
    assert.equal(parsed.zones.canarias.priceCents, 2000);
    assert.equal(parsed.zones.peninsula.priceCents, 490);
    assert.equal(parsed.pickupEnabled, true);
    assert.deepEqual(parseShippingConfig(null, base), config());
  });

  it("valida lo que escribe el admin", () => {
    const cfg = config();
    assert.equal(shippingConfigProblem(cfg), null);
    cfg.countries.push({ country: "españa", enabled: true, priceCents: 100, freeFromCents: null });
    assert.match(shippingConfigProblem(cfg) ?? "", /España/);
    const cfg2 = config();
    cfg2.zones.baleares.priceCents = -1;
    assert.match(shippingConfigProblem(cfg2) ?? "", /Baleares/);
  });
});

describe("presupuesto con destino", () => {
  const catalog = [product({ priceCents: 2000 })];
  const items = [{ productId: "p-1", qty: 1 }];

  it("cobra la tarifa de la zona", () => {
    const canarias = quote(catalog, items, base, { destination: { country: "España", postalCode: "35001" } });
    assert.equal(canarias.shippingCents, 1490);
    assert.equal(canarias.shippingLabel, "Canarias");
    const portugal = quote(catalog, items, base, { destination: { country: "Portugal", postalCode: "4000" } });
    assert.equal(portugal.shippingCents, 790);
  });

  it("falla si no se envía al destino", () => {
    assert.throws(
      () => quote(catalog, items, base, { destination: { country: "Japón", postalCode: "100" } }),
      /no enviamos/,
    );
  });

  it("recogida: sin envío, y solo si está activada", () => {
    assert.throws(() => quote(catalog, items, base, { pickup: true }), /recogida/);
    const cfg = config();
    cfg.pickupEnabled = true;
    const result = quote(catalog, items, base, { pickup: true, shipping: cfg });
    assert.equal(result.shippingCents, 0);
    assert.equal(result.shippingZone, "recogida");
  });
});

describe("pedido demo con envío por zona", () => {
  let env: ReturnType<typeof demoEnv>;
  beforeEach(() => {
    installMemoryStorage();
    env = demoEnv();
  });
  afterEach(uninstallStorage);
  const items = () => [{ productId: soap.id, qty: 1 }];

  it("recalcula el envío según el código postal", async () => {
    const placed = await env.orders.place(order(items(), { postalCode: "35500" }));
    assert.equal(placed.shippingCents, 1490);
    assert.equal(placed.shippingZone, "canarias");
  });

  it("rechaza un país sin servicio", async () => {
    await assert.rejects(env.orders.place(order(items(), { country: "Japón" })), /no enviamos/);
  });

  it("recogida en tienda: sin dirección y sin envío", async () => {
    const settings = await env.settings.load();
    await env.settings.save({ ...settings, shipping: { ...settings.shipping, pickupEnabled: true } });
    const placed = await env.orders.place(order(items(), { pickup: true, addressLine: "", city: "", postalCode: "" }));
    assert.equal(placed.shippingMethod, "recogida");
    assert.equal(placed.shippingCents, 0);
    assert.equal(placed.addressLine, "Recogida en tienda");
  });

  it("no acepta recogida si la tienda no la ofrece", async () => {
    await assert.rejects(env.orders.place(order(items(), { pickup: true })), /recogida/);
  });

  it("los cambios de tarifas se guardan en el almacén", async () => {
    const settings = await env.settings.load();
    settings.shipping.zones.canarias.priceCents = 2500;
    await env.settings.save(settings);
    const placed = await env.orders.place(order(items(), { postalCode: "38001" }));
    assert.equal(placed.shippingCents, 2500);
    settings.shipping.zones.baleares.priceCents = -5;
    await assert.rejects(env.settings.save(settings), /Baleares/);
  });
});
