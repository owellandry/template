import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it } from "node:test";
import { enabledPaymentMethods } from "@/domain/checkout/payment-methods";
import { quote, shippingCentsFor } from "@/domain/pricing/pricing";
import {
  brandProblem,
  dataProblem,
  defaultSetupConfig,
  isSetupComplete,
  jwtRole,
  migrateSetup,
  paymentsProblem,
  SETUP_VERSION,
  setupProblem,
  shopProblem,
  type SetupConfig,
} from "@/domain/setup/setup-config";
import { formatMoney } from "@/domain/shared/money";
import { defaultPaymentSettings, defaultShippingSettings } from "@/domain/shared/shop";
import { seedProducts } from "@/infrastructure/demo/seed";
import {
  fetchRemoteStatus,
  createRemoteSetupRepository,
  SetupUnavailableError,
} from "@/infrastructure/setup/remote-setup-repository";
import { createLocalSetupRepository } from "@/infrastructure/setup/local-setup-repository";
import { clearDraft, readDraft, writeDraft } from "@/infrastructure/setup/setup-draft";
import { provisionSupabase, shopSettingsRow, type ProvisionClient } from "@/infrastructure/supabase/supabase-provisioner";
import { SetupError } from "@/application/ports/setup-repository";

const VALID_IBAN = "ES91 2100 0418 4502 0005 1332";

function validConfig(): SetupConfig {
  const config = defaultSetupConfig();
  config.brand.bankIban = VALID_IBAN;
  return config;
}

// Un localStorage mínimo en memoria.
class MemoryStorage {
  private data = new Map<string, string>();
  getItem(key: string): string | null {
    return this.data.get(key) ?? null;
  }
  setItem(key: string, value: string): void {
    this.data.set(key, value);
  }
  removeItem(key: string): void {
    this.data.delete(key);
  }
}

function withStorage(): void {
  beforeEach(() => {
    Object.defineProperty(globalThis, "localStorage", { value: new MemoryStorage(), configurable: true });
  });
  afterEach(() => {
    Reflect.deleteProperty(globalThis, "localStorage");
  });
}

describe("configuración de la instalación", () => {
  it("por defecto cobra 4,90 € y regala el envío desde 50 €", () => {
    const config = defaultSetupConfig();
    assert.equal(config.version, SETUP_VERSION);
    assert.deepEqual(config.shop, defaultShippingSettings);
    assert.deepEqual(config.payments, defaultPaymentSettings);
    assert.equal(config.shop.shippingCents, 490);
    assert.equal(config.shop.freeShippingFromCents, 5000);
    assert.equal(config.data.seed, "ejemplo");
  });

  it("valida marca, envío, pagos y datos", () => {
    const config = validConfig();
    assert.equal(setupProblem(config), null);
    assert.match(brandProblem({ ...config.brand, name: "x" }) ?? "", /nombre/);
    assert.match(brandProblem({ ...config.brand, supportEmail: "no-es-correo" }) ?? "", /correo/);
    assert.match(shopProblem({ ...config.shop, shippingCents: -1 }) ?? "", /negativo/);
    assert.match(shopProblem({ ...config.shop, freeShippingFromCents: 1.5 }) ?? "", /negativo/);
    assert.match(dataProblem({ ...config.data, mode: "supabase", url: "http://x.supabase.co", anonKey: "k".repeat(30) }) ?? "", /https/);
    assert.match(dataProblem({ ...config.data, mode: "supabase", url: "https://x.supabase.co", anonKey: "corta" }) ?? "", /clave anon/);
  });

  it("exige al menos un método de pago y un IBAN válido si hay transferencia", () => {
    const { brand } = validConfig();
    assert.match(
      paymentsProblem({ transferEnabled: false, cashOnDeliveryEnabled: false }, brand) ?? "",
      /al menos un método/,
    );
    assert.match(
      paymentsProblem({ transferEnabled: true, cashOnDeliveryEnabled: false }, { ...brand, bankIban: "ES00 0000 0000 0000 0000 0000" }) ?? "",
      /IBAN/,
    );
    // Solo contra entrega: el IBAN de ejemplo no estorba.
    assert.equal(
      paymentsProblem({ transferEnabled: false, cashOnDeliveryEnabled: true }, { ...brand, bankIban: "ES00 0000 0000 0000 0000 0000" }),
      null,
    );
  });

  it("rechaza pegar una clave service_role", () => {
    const payload = btoa(JSON.stringify({ role: "service_role" })).replace(/=+$/, "");
    const key = `eyJhbGciOiJIUzI1NiJ9.${payload}.firma-de-prueba`;
    assert.equal(jwtRole(key), "service_role");
    assert.match(dataProblem({ mode: "supabase", url: "https://x.supabase.co", anonKey: key, seed: "ejemplo" }) ?? "", /service_role/);
    assert.match(dataProblem({ mode: "supabase", url: "https://x.supabase.co", anonKey: "sb_secret_abcdefghijklmnop", seed: "ejemplo" }) ?? "", /secreta/);
  });

  it("migra una instalación v1 conservando lo instalado", () => {
    const v1 = {
      version: 1,
      completedAt: "2026-12-01T10:00:00.000Z",
      brand: { name: "Mi tienda", supportEmail: "a@b.es", bankHolder: "Ana", bankIban: VALID_IBAN },
      data: { mode: "supabase", url: "https://abc.supabase.co", anonKey: "k".repeat(30) },
    };
    const migrated = migrateSetup(v1);
    assert.ok(migrated);
    assert.equal(migrated.version, SETUP_VERSION);
    assert.equal(migrated.brand.name, "Mi tienda");
    assert.equal(migrated.data.url, "https://abc.supabase.co");
    assert.equal(migrated.data.seed, "ejemplo");
    assert.deepEqual(migrated.shop, defaultShippingSettings);
    assert.deepEqual(migrated.payments, defaultPaymentSettings);
    assert.ok(isSetupComplete(migrated));
  });

  it("sanea valores raros y rechaza versiones desconocidas", () => {
    assert.equal(migrateSetup(null), null);
    assert.equal(migrateSetup("texto"), null);
    assert.equal(migrateSetup({ version: 0 }), null);
    assert.equal(migrateSetup({ version: "2" }), null);
    assert.equal(migrateSetup({ version: SETUP_VERSION + 1 }), null);
    const sane = migrateSetup({
      version: SETUP_VERSION,
      shop: { currency: "XXX", shippingCents: -5, freeShippingFromCents: "mucho" },
      payments: { transferEnabled: "sí" },
      data: { mode: "otro", seed: "rara" },
    });
    assert.ok(sane);
    assert.deepEqual(sane.shop, defaultShippingSettings);
    assert.deepEqual(sane.payments, defaultPaymentSettings);
    assert.equal(sane.data.mode, "demo");
    assert.equal(sane.data.seed, "ejemplo");
    assert.equal(sane.completedAt, null);
  });

  it("la versión actual pasa por la migración sin cambios", () => {
    const config = { ...validConfig(), completedAt: "2026-12-20T00:00:00.000Z" };
    assert.deepEqual(migrateSetup(JSON.parse(JSON.stringify(config))), config);
  });
});

describe("envío y moneda configurables", () => {
  const soap = seedProducts.find((product) => product.slug === "jabon-de-oliva");

  it("el envío sale de la configuración que se le pasa", () => {
    assert.equal(shippingCentsFor(1000, { shippingCents: 700, freeShippingFromCents: 3000 }), 700);
    assert.equal(shippingCentsFor(3000, { shippingCents: 700, freeShippingFromCents: 3000 }), 0);
    assert.equal(shippingCentsFor(0, { shippingCents: 700, freeShippingFromCents: 3000 }), 0);
    assert.equal(shippingCentsFor(10, { shippingCents: 700, freeShippingFromCents: 0 }), 0);
  });

  it("quote usa los ajustes de envío", () => {
    assert.ok(soap);
    const priced = quote(seedProducts, [{ productId: soap.id, qty: 1 }], {
      shippingCents: 1200,
      freeShippingFromCents: 2000,
    });
    assert.equal(priced.shippingCents, 1200);
    assert.equal(priced.totalCents, 900 + 1200);
  });

  it("da formato con la moneda elegida", () => {
    assert.match(formatMoney(1250, "EUR"), /12,50/);
    assert.match(formatMoney(1250, "EUR"), /€/);
    assert.match(formatMoney(1250, "USD"), /US\$|\$/);
  });
});

describe("métodos de pago", () => {
  it("el checkout solo ofrece los activos", () => {
    assert.deepEqual(enabledPaymentMethods({ transferEnabled: true, cashOnDeliveryEnabled: true }), [
      "transferencia",
      "contra_entrega",
    ]);
    assert.deepEqual(enabledPaymentMethods({ transferEnabled: false, cashOnDeliveryEnabled: true }), ["contra_entrega"]);
    assert.deepEqual(enabledPaymentMethods({ transferEnabled: true, cashOnDeliveryEnabled: false }), ["transferencia"]);
    assert.deepEqual(enabledPaymentMethods({ transferEnabled: false, cashOnDeliveryEnabled: false }), []);
  });
});

describe("instalación local (sin Worker)", () => {
  withStorage();

  it("instala una vez y se bloquea después", async () => {
    const repo = createLocalSetupRepository();
    assert.equal((await repo.status()).installed, false);
    const saved = await repo.install(validConfig(), "");
    assert.ok(saved.completedAt);
    const status = await repo.status();
    assert.equal(status.installed, true);
    assert.equal(status.config?.brand.name, "Casa Lote");
    await assert.rejects(repo.install(validConfig(), ""), (error: unknown) => error instanceof SetupError && error.status === 409);
    await repo.reset();
    assert.equal((await repo.status()).installed, false);
  });

  it("no instala una configuración inválida", async () => {
    const repo = createLocalSetupRepository();
    await assert.rejects(repo.install(defaultSetupConfig(), ""), /IBAN/);
  });
});

describe("borrador de instalación", () => {
  withStorage();

  it("guarda y recupera el progreso, y se puede borrar", () => {
    assert.equal(readDraft(), null);
    const config = validConfig();
    config.brand.name = "Borrador";
    writeDraft({ step: 3, config });
    const draft = readDraft();
    assert.ok(draft);
    assert.equal(draft.step, 3);
    assert.equal(draft.config.brand.name, "Borrador");
    assert.equal(draft.config.completedAt, null);
    clearDraft();
    assert.equal(readDraft(), null);
  });

  it("ignora un borrador corrupto", () => {
    localStorage.setItem("casa-lote-setup-draft", "{no es json");
    assert.equal(readDraft(), null);
  });
});

describe("cliente del Worker", () => {
  function jsonResponse(body: unknown, status = 200): Response {
    return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
  }

  it("lee el estado público", async () => {
    const config = { ...validConfig(), completedAt: "2026-12-20T00:00:00.000Z" };
    const status = await fetchRemoteStatus(async () =>
      jsonResponse({ service: "casa-lote-setup", installed: true, ready: true, requiresToken: true, config }),
    );
    assert.ok(status);
    assert.equal(status.source, "server");
    assert.equal(status.installed, true);
    assert.equal(status.requiresToken, true);
    assert.equal(status.config?.brand.name, "Casa Lote");
  });

  it("sin Worker (HTML de la SPA o red caída) devuelve null", async () => {
    assert.equal(
      await fetchRemoteStatus(async () => new Response("<html></html>", { headers: { "content-type": "text/html" } })),
      null,
    );
    assert.equal(await fetchRemoteStatus(async () => jsonResponse({ otra: "cosa" })), null);
    assert.equal(
      await fetchRemoteStatus(async () => {
        throw new TypeError("network");
      }),
      null,
    );
  });

  it("un 429 o 5xx pasajero del Worker se reintenta y no cae al modo local", async () => {
    let calls = 0;
    const sleeps: number[] = [];
    const status = await fetchRemoteStatus(
      async () => {
        calls += 1;
        if (calls < 3) return jsonResponse({ error: "rate_limited" }, calls === 1 ? 429 : 503);
        return jsonResponse({ service: "casa-lote-setup", installed: false, ready: true, requiresToken: true, config: null });
      },
      async (ms) => {
        sleeps.push(ms);
      },
    );
    assert.equal(calls, 3);
    assert.deepEqual(sleeps, [400, 1200]);
    assert.equal(status?.source, "server");
  });

  it("si el Worker sigue fallando lanza SetupUnavailableError en vez de devolver null", async () => {
    await assert.rejects(
      fetchRemoteStatus(
        async () => jsonResponse({ error: "boom" }, 500),
        async () => undefined,
      ),
      (error: unknown) => error instanceof SetupUnavailableError && error.status === 500,
    );
  });

  it("propaga el error del servidor con su estado", async () => {
    const repo = createRemoteSetupRepository(
      { source: "server", installed: false, ready: true, requiresToken: true, config: null },
      async () => jsonResponse({ error: "El token de instalación no es correcto." }, 401),
    );
    await assert.rejects(repo.verifyToken("mal"), (error: unknown) => {
      return error instanceof SetupError && error.status === 401 && /token/.test(error.message);
    });
  });

  it("envía el token y la configuración al instalar", async () => {
    let sent: { url: string; body: unknown } | null = null;
    const repo = createRemoteSetupRepository(
      { source: "server", installed: false, ready: true, requiresToken: true, config: null },
      async (input, init) => {
        sent = { url: String(input), body: JSON.parse(String(init?.body)) };
        return jsonResponse({ ok: true, config: { ...validConfig(), completedAt: "2026-12-20T00:00:00.000Z" } }, 201);
      },
    );
    const saved = await repo.install(validConfig(), "secreto");
    assert.ok(saved.completedAt);
    assert.ok(sent);
    const request = sent as { url: string; body: { token: string; config: SetupConfig } };
    assert.equal(request.url, "/api/setup");
    assert.equal(request.body.token, "secreto");
    assert.equal(request.body.config.brand.bankIban, VALID_IBAN);
  });
});

describe("instalador de Supabase", () => {
  type Call = string;
  function fakeClient(options: {
    signUp?: { session: unknown; error?: string };
    signIn?: { session: unknown; error?: string };
    claimError?: string;
    isAdmin?: boolean;
  }): { client: ProvisionClient; calls: Call[]; rows: Record<string, unknown>[] } {
    const calls: Call[] = [];
    const rows: Record<string, unknown>[] = [];
    const client: ProvisionClient = {
      auth: {
        async signUp() {
          calls.push("signUp");
          return {
            data: { session: options.signUp?.session ?? null },
            error: options.signUp?.error ? { message: options.signUp.error } : null,
          };
        },
        async signInWithPassword() {
          calls.push("signIn");
          return {
            data: { session: options.signIn?.session ?? null },
            error: options.signIn?.error ? { message: options.signIn.error } : null,
          };
        },
      },
      async rpc(name) {
        calls.push(`rpc:${name}`);
        if (name === "claim_first_admin") {
          return { data: null, error: options.claimError ? { message: options.claimError } : null };
        }
        return { data: options.isAdmin ?? false, error: null };
      },
      from(table) {
        return {
          async upsert(values) {
            calls.push(`upsert:${table}`);
            rows.push(values);
            return { error: null };
          },
        };
      },
    };
    return { client, calls, rows };
  }

  it("crea la cuenta, reclama el admin y guarda shop_settings", async () => {
    const { client, calls, rows } = fakeClient({ signUp: { session: {} } });
    const config = validConfig();
    config.shop = { currency: "GBP", shippingCents: 600, freeShippingFromCents: 4000 };
    config.payments = { transferEnabled: false, cashOnDeliveryEnabled: true };
    const result = await provisionSupabase(config, { email: "a@b.es", password: "12345678" }, client);
    assert.deepEqual(result, { adminReady: true, settingsSaved: true });
    assert.deepEqual(calls, ["signUp", "rpc:claim_first_admin", "upsert:shop_settings"]);
    assert.deepEqual(rows[0], shopSettingsRow(config));
    assert.deepEqual(rows[0], {
      id: true,
      currency: "GBP",
      shipping_cents: 600,
      free_shipping_from_cents: 4000,
      transfer_enabled: false,
      cod_enabled: true,
    });
  });

  it("sin administrador no toca nada", async () => {
    const { client, calls } = fakeClient({});
    assert.deepEqual(await provisionSupabase(validConfig(), null, client), { adminReady: false, settingsSaved: false });
    assert.deepEqual(calls, []);
  });

  it("si Supabase pide confirmar el correo, lo explica", async () => {
    const { client } = fakeClient({ signIn: { session: null, error: "Email not confirmed" } });
    await assert.rejects(provisionSupabase(validConfig(), { email: "a@b.es", password: "12345678" }, client), /confirmar el correo/);
  });

  it("si ya hay otro admin, no sigue", async () => {
    const { client } = fakeClient({ signUp: { session: {} }, claimError: "Ya existe un administrador en este proyecto.", isAdmin: false });
    await assert.rejects(provisionSupabase(validConfig(), { email: "a@b.es", password: "12345678" }, client), /ya tiene un administrador/);
  });

  it("si ya es el admin, continúa y guarda los ajustes", async () => {
    const { client, calls } = fakeClient({
      signUp: { session: null, error: "User already registered" },
      signIn: { session: {} },
      claimError: "Ya existe un administrador en este proyecto.",
      isAdmin: true,
    });
    const result = await provisionSupabase(validConfig(), { email: "a@b.es", password: "12345678" }, client);
    assert.equal(result.settingsSaved, true);
    assert.deepEqual(calls, ["signUp", "signIn", "rpc:claim_first_admin", "rpc:is_admin", "upsert:shop_settings"]);
  });
});
