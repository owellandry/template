import assert from "node:assert/strict";
import { beforeEach, describe, it } from "node:test";
import {
  checkAddress,
  checkoutPrefill,
  defaultAddress,
  emptyAddress,
  loginProblem,
  passwordProblem,
  registrationProblem,
  toAccountOrder,
  type Address,
  type AddressInput,
} from "@/domain/customer/customer";
import { createDemoCustomerAccount } from "@/infrastructure/demo/demo-customer-account";
import { ADMIN_SESSION_KEY } from "@/infrastructure/storage-keys";
import { demoEnv, order, soap } from "./helpers/demo-env";
import { installMemoryStorage, MemoryStorage } from "./helpers/memory-storage";

const valid = { name: "Ada Lovelace", email: "Ada@Example.com", password: "clave-larga-1" };
const home: AddressInput = {
  ...emptyAddress(),
  label: "Casa",
  fullName: "Ada Lovelace",
  addressLine: "Calle Mayor 1",
  city: "Madrid",
  postalCode: "28001",
};

describe("cuentas de cliente: dominio", () => {
  it("valida registro, clave y acceso", () => {
    assert.equal(registrationProblem(valid), null);
    assert.match(registrationProblem({ ...valid, name: "A" }) ?? "", /nombre/);
    assert.match(registrationProblem({ ...valid, email: "x" }) ?? "", /correo/);
    assert.match(registrationProblem({ ...valid, password: "corta" }) ?? "", /8 caracteres/);
    assert.match(passwordProblem("x".repeat(73)) ?? "", /larga/);
    assert.match(loginProblem("x", "y") ?? "", /correo/);
    assert.match(loginProblem("a@b.es", "") ?? "", /clave/);
  });

  it("normaliza y valida direcciones", () => {
    const ok = checkAddress({ ...home, label: "  ", country: " " });
    assert.ok(ok.ok);
    if (ok.ok) assert.deepEqual([ok.address.label, ok.address.country], ["Casa", "España"]);
    assert.equal(checkAddress({ ...home, addressLine: "ab" }).ok, false);
    assert.equal(checkAddress({ ...home, fullName: "" }).ok, false);
    assert.equal(checkAddress({ ...home, postalCode: "1" }).ok, false);
    assert.equal(checkAddress({ ...home, label: "x".repeat(31) }).ok, false);
  });

  it("precarga el pago con la sesión y la dirección predeterminada", () => {
    const session = { id: "1", email: "ada@example.com", name: "Ada", phone: "600" };
    const addresses: Address[] = [
      { ...home, id: "a", isDefault: false },
      { ...home, id: "b", isDefault: true, fullName: "Ada L.", phone: "" },
    ];
    assert.equal(defaultAddress(addresses)?.id, "b");
    assert.equal(defaultAddress([]), null);
    assert.deepEqual(checkoutPrefill(session, defaultAddress(addresses)), {
      customerName: "Ada L.",
      customerEmail: "ada@example.com",
      customerPhone: "600",
      addressLine: "Calle Mayor 1",
      city: "Madrid",
      postalCode: "28001",
      country: "España",
    });
    assert.equal(checkoutPrefill(session, null).addressLine, "");
    assert.equal(checkoutPrefill(session, null).customerName, "Ada");
  });
});

describe("cuentas de cliente: adaptador demo", () => {
  let storage: Storage;
  let ids: number;
  const make = () => {
    const env = demoEnv();
    const account = createDemoCustomerAccount(storage, env.store, () => `id-${++ids}`);
    return { env, account };
  };
  beforeEach(() => {
    storage = installMemoryStorage(new MemoryStorage());
    ids = 0;
  });

  it("se registra, entra directamente y no toca la sesión del panel", async () => {
    const { account } = make();
    const result = await account.register(valid);
    assert.equal(result.needsConfirmation, false);
    assert.equal(result.session?.email, "ada@example.com");
    assert.equal((await account.currentSession())?.name, "Ada Lovelace");
    assert.equal(storage.getItem(ADMIN_SESSION_KEY), null);
    await assert.rejects(account.register(valid), /ya tiene cuenta/);
  });

  it("inicia y cierra sesión; no guarda la clave en claro", async () => {
    const { account } = make();
    await account.register(valid);
    await account.signOut();
    assert.equal(await account.currentSession(), null);
    await assert.rejects(account.signIn("ada@example.com", "otra-clave-1"), /incorrectos/);
    await assert.rejects(account.signIn("nadie@example.com", valid.password), /incorrectos/);
    assert.equal((await account.signIn(" ADA@example.com ", valid.password)).id, "id-1");
    assert.ok(!(storage.getItem("casa-lote-customers") ?? "").includes(valid.password));
  });

  it("recupera la clave sin revelar si la cuenta existe", async () => {
    const { account } = make();
    await account.register(valid);
    await account.signOut();
    await account.requestPasswordReset("nadie@example.com");
    await assert.rejects(account.updatePassword("nueva-clave-1"), /no es válido/);
    await account.requestPasswordReset("ada@example.com");
    await assert.rejects(account.updatePassword("corta"), /8 caracteres/);
    await account.updatePassword("nueva-clave-1");
    await assert.rejects(account.signIn("ada@example.com", valid.password), /incorrectos/);
    assert.ok(await account.signIn("ada@example.com", "nueva-clave-1"));
    await assert.rejects(account.updatePassword("otra-clave-123").then(() => account.updatePassword("x")), /8 caracteres/);
  });

  it("edita el perfil y gestiona direcciones con una predeterminada", async () => {
    const { account } = make();
    await assert.rejects(account.listAddresses(), /Inicia sesión/);
    await account.register(valid);
    assert.equal((await account.updateProfile({ name: "Ada L.", phone: "600" })).phone, "600");
    await assert.rejects(account.updateProfile({ name: "A", phone: "" }), /nombre/);

    const first = await account.saveAddress(home);
    assert.equal(first.length, 1);
    assert.equal(first[0]?.isDefault, true);
    const second = await account.saveAddress({ ...home, label: "Trabajo", addressLine: "Gran Vía 2", isDefault: true });
    assert.equal(second.length, 2);
    assert.deepEqual(second.filter((entry) => entry.isDefault).map((entry) => entry.label), ["Trabajo"]);
    const edited = await account.saveAddress({ ...(second.find((entry) => entry.label === "Casa") as Address), city: "Getafe" });
    assert.equal(edited.find((entry) => entry.label === "Casa")?.city, "Getafe");
    assert.equal(edited.length, 2);
    const left = await account.removeAddress(second.find((entry) => entry.isDefault)?.id as string);
    assert.deepEqual(left.map((entry) => [entry.label, entry.isDefault]), [["Casa", true]]);
    await assert.rejects(account.saveAddress({ ...home, addressLine: "x" }), /dirección/);
  });

  it("limita el número de direcciones", async () => {
    const { account } = make();
    await account.register(valid);
    for (let index = 0; index < 10; index += 1) await account.saveAddress({ ...home, label: `D${index}` });
    await assert.rejects(account.saveAddress({ ...home, label: "extra" }), /hasta 10/);
  });

  it("lista solo los pedidos de su correo, sin costes", async () => {
    const { env, account } = make();
    const mine = await env.orders.place(order([{ productId: soap.id, variantId: null, qty: 1 }], { customerEmail: "ada@example.com" }));
    await env.orders.place(order([{ productId: soap.id, variantId: null, qty: 1 }], { customerEmail: "otra@example.com" }));
    await account.register(valid);
    const orders = await account.listOrders();
    assert.deepEqual(orders.map((entry) => entry.number), [mine.number]);
    assert.ok(!("costCents" in (orders[0] as object)));
    assert.equal(orders[0]?.items[0]?.name, soap.name);
    assert.equal(toAccountOrder(mine).totalCents, mine.totalCents);
    assert.equal(await account.linkOrders(), 0);
  });
});
