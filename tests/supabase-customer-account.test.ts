import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { SupabaseClient } from "@supabase/supabase-js";
import { emptyAddress, type AddressInput } from "@/domain/customer/customer";
import { toAccountOrderFromRow, toAddress, toAddressRow, type AccountOrderRow } from "@/infrastructure/customer/customer-rows";
import { createSupabaseCustomerAccount } from "@/infrastructure/supabase/supabase-customer-account";

type Op = { table: string; op: string; values: unknown; filters: Array<[string, unknown]> };

type Fake = {
  client: SupabaseClient;
  ops: Op[];
  rpcs: string[];
  authCalls: Array<{ name: string; args: unknown }>;
};

/** Cliente de Supabase mínimo: registra las operaciones y responde con lo que pide cada prueba. */
function fake(options: {
  role?: string;
  signUp?: { user: unknown; session: unknown };
  signInError?: string;
  rows?: Record<string, unknown[]>;
  rpc?: Record<string, unknown>;
  user?: unknown;
} = {}): Fake {
  const ops: Op[] = [];
  const rpcs: string[] = [];
  const authCalls: Fake["authCalls"] = [];
  const user = options.user ?? { id: "u1", email: "ada@example.com", user_metadata: { name: "Ada", phone: "600" } };
  const from = (table: string) => {
    const state: Op = { table, op: "select", values: null, filters: [] };
    const api = {
      select: () => api,
      order: () => api,
      insert: (values: unknown) => {
        state.op = "insert";
        state.values = values;
        return api;
      },
      update: (values: unknown) => {
        state.op = "update";
        state.values = values;
        return api;
      },
      delete: () => {
        state.op = "delete";
        return api;
      },
      eq: (key: string, value: unknown) => {
        state.filters.push([key, value]);
        return api;
      },
      maybeSingle: async () => ({ data: table === "profiles" ? { role: options.role ?? "customer" } : null, error: null }),
      // biome-ignore lint/suspicious/noThenProperty: el constructor de consultas de Supabase se puede esperar con await
      then: (resolve: (value: { data: unknown[]; error: null }) => unknown) => {
        ops.push({ ...state });
        return Promise.resolve(resolve({ data: options.rows?.[table] ?? [], error: null }));
      },
    };
    return api;
  };
  const client = {
    from,
    rpc: async (name: string) => {
      rpcs.push(name);
      return { data: options.rpc?.[name] ?? null, error: null };
    },
    auth: {
      signUp: async (args: unknown) => {
        authCalls.push({ name: "signUp", args });
        return { data: options.signUp ?? { user, session: { access_token: "t" } }, error: null };
      },
      signInWithPassword: async (args: unknown) => {
        authCalls.push({ name: "signIn", args });
        return options.signInError ? { data: { user: null }, error: { message: options.signInError } } : { data: { user }, error: null };
      },
      signOut: async () => {
        authCalls.push({ name: "signOut", args: null });
        return { error: null };
      },
      getUser: async () => ({ data: { user } }),
      getSession: async () => ({ data: { session: { user } } }),
      resetPasswordForEmail: async (email: string, args: unknown) => {
        authCalls.push({ name: "reset", args: { email, args } });
        return { error: null };
      },
      updateUser: async (args: unknown) => {
        authCalls.push({ name: "update", args });
        return { data: { user }, error: null };
      },
    },
  } as unknown as SupabaseClient;
  return { client, ops, rpcs, authCalls };
}

const home: AddressInput = { ...emptyAddress(), fullName: "Ada Lovelace", addressLine: "Calle Mayor 1", city: "Madrid", postalCode: "28001" };

describe("cuentas de cliente: filas de Supabase", () => {
  it("convierte direcciones en los dos sentidos", () => {
    const row = { id: "a", ...toAddressRow({ ...home, label: "Casa", isDefault: true }) };
    assert.equal(row.full_name, "Ada Lovelace");
    assert.equal(toAddress(row).addressLine, "Calle Mayor 1");
    assert.equal(toAddress(row).isDefault, true);
  });

  it("convierte pedidos de my_orders sin costes", () => {
    const row: AccountOrderRow = {
      number: "CL-1",
      status: "pagado",
      created_at: "2026-01-01T00:00:00Z",
      payment_method: "tarjeta",
      shipping_method: "envio",
      city: "Madrid",
      subtotal_cents: 1000,
      discount_cents: 100,
      shipping_cents: 490,
      total_cents: 1390,
      items: [{ name: "Taza", variant_label: "", qty: 2, unit_price_cents: 500 }],
      return_request: null,
    };
    const order = toAccountOrderFromRow(row);
    assert.equal(order.totalCents, 1390);
    assert.deepEqual(order.items, [{ name: "Taza", variantLabel: "", qty: 2, unitPriceCents: 500 }]);
    assert.ok(!("cost_cents" in order));
  });
});

describe("cuentas de cliente: adaptador Supabase", () => {
  const origin = () => "https://tienda.example";

  it("registra con el nombre como metadato y vincula pedidos anteriores", async () => {
    const env = fake();
    const result = await createSupabaseCustomerAccount(() => env.client, origin).register({
      name: " Ada ",
      email: " Ada@Example.com ",
      password: "clave-larga-1",
    });
    assert.equal(result.needsConfirmation, false);
    assert.equal(result.session?.name, "Ada");
    assert.deepEqual(env.authCalls[0]?.args, {
      email: "ada@example.com",
      password: "clave-larga-1",
      options: { data: { name: "Ada" }, emailRedirectTo: "https://tienda.example/cuenta" },
    });
    assert.deepEqual(env.rpcs, ["link_my_orders"]);
  });

  it("pide confirmar el correo si no hay sesión y detecta correos ya registrados", async () => {
    const pending = fake({ signUp: { user: { id: "u2", identities: [{}] }, session: null } });
    assert.equal(
      (await createSupabaseCustomerAccount(() => pending.client, origin).register({ name: "Ada", email: "a@b.es", password: "clave-larga-1" })).needsConfirmation,
      true,
    );
    const taken = fake({ signUp: { user: { id: "u3", identities: [] }, session: null } });
    await assert.rejects(
      createSupabaseCustomerAccount(() => taken.client, origin).register({ name: "Ada", email: "a@b.es", password: "clave-larga-1" }),
      /ya tiene cuenta/,
    );
  });

  it("rechaza las cuentas de admin y traduce los errores de acceso", async () => {
    const admin = fake({ role: "admin" });
    await assert.rejects(createSupabaseCustomerAccount(() => admin.client, origin).signIn("a@b.es", "x"), /panel/);
    assert.ok(admin.authCalls.some((call) => call.name === "signOut"));
    assert.equal(await createSupabaseCustomerAccount(() => admin.client, origin).currentSession(), null);
    const wrong = fake({ signInError: "Invalid login credentials" });
    await assert.rejects(createSupabaseCustomerAccount(() => wrong.client, origin).signIn("a@b.es", "x"), /incorrectos/);
    const ok = fake();
    assert.equal((await createSupabaseCustomerAccount(() => ok.client, origin).signIn("a@b.es", "x")).email, "ada@example.com");
    assert.deepEqual(ok.rpcs, ["link_my_orders"]);
  });

  it("recupera y cambia la clave con redirección a la tienda", async () => {
    const env = fake();
    const account = createSupabaseCustomerAccount(() => env.client, origin);
    await account.requestPasswordReset("A@b.es");
    assert.deepEqual(env.authCalls[0]?.args, { email: "a@b.es", args: { redirectTo: "https://tienda.example/cuenta/restablecer" } });
    await assert.rejects(account.updatePassword("corta"), /8 caracteres/);
    await account.updatePassword("nueva-clave-1");
    assert.deepEqual(env.authCalls.at(-1)?.args, { password: "nueva-clave-1" });
    await account.updateProfile({ name: "Ada L.", phone: "611" });
    assert.deepEqual(env.authCalls.at(-1)?.args, { data: { name: "Ada L.", phone: "611" } });
  });

  it("la primera dirección es la predeterminada y quita la anterior antes de insertar", async () => {
    const env = fake();
    await createSupabaseCustomerAccount(() => env.client, origin).saveAddress(home);
    const [clear, insert] = env.ops.filter((op) => op.op !== "select");
    assert.equal(clear?.op, "update");
    assert.deepEqual(clear?.values, { is_default: false });
    assert.equal(insert?.op, "insert");
    const inserted = insert?.values as { user_id: string; is_default: boolean };
    assert.equal(inserted.user_id, "u1");
    assert.equal(inserted.is_default, true);
  });

  it("edita una existente por id y borra", async () => {
    const existing = { id: "a1", ...toAddressRow({ ...home, isDefault: true }) };
    const env = fake({ rows: { customer_addresses: [existing] } });
    const account = createSupabaseCustomerAccount(() => env.client, origin);
    await account.saveAddress({ ...home, id: "a1", city: "Getafe", isDefault: true });
    const update = env.ops.filter((op) => op.op === "update").at(-1);
    assert.deepEqual(update?.filters, [["id", "a1"]]);
    await account.removeAddress("a1");
    assert.equal(env.ops.some((op) => op.op === "delete" && op.filters[0]?.[1] === "a1"), true);
    await assert.rejects(account.saveAddress({ ...home, addressLine: "x" }), /dirección/);
  });

  it("lee los pedidos con la RPC my_orders y vincula con link_my_orders", async () => {
    const env = fake({ rpc: { my_orders: [], link_my_orders: 3 } });
    const account = createSupabaseCustomerAccount(() => env.client, origin);
    assert.deepEqual(await account.listOrders(), []);
    assert.equal(await account.linkOrders(), 3);
    assert.deepEqual(env.rpcs, ["my_orders", "link_my_orders"]);
  });
});
