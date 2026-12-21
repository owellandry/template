import type { SupabaseClient, User } from "@supabase/supabase-js";
import type { CustomerAccount } from "@/application/ports/customer-account";
import {
  checkAddress,
  loginProblem,
  MAX_ADDRESSES,
  normalizeCustomerEmail,
  passwordProblem,
  registrationProblem,
  type Address,
  type CustomerSession,
} from "@/domain/customer/customer";
import {
  toAccountOrderFromRow,
  toAddress,
  toAddressRow,
  type AccountOrderRow,
  type AddressRow,
} from "@/infrastructure/customer/customer-rows";
import { supabase } from "./supabase-client";
import { raise } from "./supabase-errors";

function sessionOf(user: User): CustomerSession {
  const meta = (user.user_metadata ?? {}) as { name?: unknown; phone?: unknown };
  return {
    id: user.id,
    email: user.email ?? "",
    name: typeof meta.name === "string" ? meta.name : "",
    phone: typeof meta.phone === "string" ? meta.phone : "",
  };
}

function friendlyAuth(message: string): Error {
  if (/invalid login/i.test(message)) return new Error("Correo o clave incorrectos.");
  if (/email not confirmed/i.test(message)) return new Error("Confirma tu correo con el enlace que te enviamos y vuelve a entrar.");
  if (/rate limit|too many/i.test(message)) return new Error("Demasiados intentos. Espera un momento y vuelve a probar.");
  if (/password/i.test(message) && /weak|short|least/i.test(message)) return new Error("La clave es demasiado débil.");
  return new Error(message);
}

/**
 * Cuentas de cliente con Supabase Auth. El rol `customer` lo asigna el trigger
 * `casa_lote_handle_new_user`; las cuentas `admin` no entran por aquí.
 */
export function createSupabaseCustomerAccount(
  client: () => SupabaseClient = supabase,
  origin: () => string = () => window.location.origin,
): CustomerAccount {
  async function requireUser(): Promise<User> {
    const { data } = await client().auth.getUser();
    if (!data.user) throw new Error("Inicia sesión para ver tu cuenta.");
    return data.user;
  }

  async function addresses(): Promise<Address[]> {
    const { data, error } = await client()
      .from("customer_addresses")
      .select("*")
      .order("is_default", { ascending: false })
      .order("created_at", { ascending: true });
    raise(error);
    return ((data ?? []) as AddressRow[]).map(toAddress);
  }

  return {
    async register(input) {
      const problem = registrationProblem(input);
      if (problem) throw new Error(problem);
      const email = normalizeCustomerEmail(input.email);
      const { data, error } = await client().auth.signUp({
        email,
        password: input.password,
        options: { data: { name: input.name.trim() }, emailRedirectTo: `${origin()}/cuenta` },
      });
      if (error) throw friendlyAuth(error.message);
      // Con protección contra enumeración, un correo ya registrado devuelve un usuario sin identidades.
      if (data.user && data.user.identities?.length === 0) {
        throw new Error("Ese correo ya tiene cuenta. Inicia sesión o recupera tu clave.");
      }
      if (!data.session || !data.user) return { session: null, needsConfirmation: true };
      await client().rpc("link_my_orders");
      return { session: sessionOf(data.user), needsConfirmation: false };
    },
    async signIn(email, password) {
      const problem = loginProblem(email, password);
      if (problem) throw new Error(problem);
      const db = client();
      const auth = await db.auth.signInWithPassword({ email: normalizeCustomerEmail(email), password });
      if (auth.error || !auth.data.user) throw friendlyAuth(auth.error?.message ?? "No pude entrar.");
      const profile = await db.from("profiles").select("role").eq("id", auth.data.user.id).maybeSingle();
      if ((profile.data as { role?: string } | null)?.role === "admin") {
        await db.auth.signOut();
        throw new Error("Esta cuenta es del panel de la tienda. Entra por /admin/entrar.");
      }
      await db.rpc("link_my_orders");
      return sessionOf(auth.data.user);
    },
    async signOut() {
      const { error } = await client().auth.signOut();
      raise(error);
    },
    async currentSession() {
      const db = client();
      const { data } = await db.auth.getSession();
      const user = data.session?.user;
      if (!user) return null;
      const profile = await db.from("profiles").select("role").eq("id", user.id).maybeSingle();
      // Una sesión de admin no es una cuenta de cliente.
      if ((profile.data as { role?: string } | null)?.role === "admin") return null;
      return sessionOf(user);
    },
    async requestPasswordReset(email) {
      const clean = normalizeCustomerEmail(email);
      if (loginProblem(clean, "x")) throw new Error("El correo no es válido.");
      const { error } = await client().auth.resetPasswordForEmail(clean, { redirectTo: `${origin()}/cuenta/restablecer` });
      // Los errores de «correo desconocido» no se enseñan: no se revela quién tiene cuenta.
      if (error && /rate limit|too many/i.test(error.message)) throw friendlyAuth(error.message);
    },
    async updatePassword(password) {
      const problem = passwordProblem(password);
      if (problem) throw new Error(problem);
      const { error } = await client().auth.updateUser({ password });
      if (error) throw friendlyAuth(error.message);
    },
    async updateProfile(input) {
      const name = input.name.trim();
      const phone = input.phone.trim();
      if (name.length < 2 || name.length > 80) throw new Error("Escribe tu nombre.");
      if (phone.length > 30) throw new Error("El teléfono es demasiado largo.");
      const { data, error } = await client().auth.updateUser({ data: { name, phone } });
      if (error || !data.user) throw friendlyAuth(error?.message ?? "No pude guardar tus datos.");
      return sessionOf(data.user);
    },
    listAddresses: addresses,
    async saveAddress(input) {
      const checked = checkAddress(input);
      if (!checked.ok) throw new Error(checked.message);
      const user = await requireUser();
      const db = client();
      const current = await addresses();
      const isNew = !checked.address.id || !current.some((entry) => entry.id === checked.address.id);
      if (isNew && current.length >= MAX_ADDRESSES) throw new Error(`Puedes guardar hasta ${MAX_ADDRESSES} direcciones.`);
      const makeDefault = checked.address.isDefault || current.length === 0;
      // Solo puede haber una predeterminada (índice único): se quita la anterior primero.
      if (makeDefault) {
        const cleared = await db.from("customer_addresses").update({ is_default: false }).eq("user_id", user.id).eq("is_default", true);
        raise(cleared.error);
      }
      const row = { ...toAddressRow(checked.address), is_default: makeDefault };
      const saved = isNew
        ? await db.from("customer_addresses").insert({ ...row, user_id: user.id })
        : await db.from("customer_addresses").update(row).eq("id", checked.address.id as string);
      raise(saved.error);
      return addresses();
    },
    async removeAddress(id) {
      const db = client();
      const { error } = await db.from("customer_addresses").delete().eq("id", id);
      raise(error);
      const left = await addresses();
      if (left.length > 0 && !left.some((entry) => entry.isDefault)) {
        const first = left[0] as Address;
        raise((await db.from("customer_addresses").update({ is_default: true }).eq("id", first.id)).error);
        return addresses();
      }
      return left;
    },
    async listOrders() {
      const { data, error } = await client().rpc("my_orders");
      raise(error);
      return ((data ?? []) as AccountOrderRow[]).map(toAccountOrderFromRow);
    },
    async linkOrders() {
      const { data, error } = await client().rpc("link_my_orders");
      raise(error);
      return typeof data === "number" ? data : 0;
    },
  };
}
