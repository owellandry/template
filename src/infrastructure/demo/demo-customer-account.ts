import type { CustomerAccount } from "@/application/ports/customer-account";
import {
  checkAddress,
  loginProblem,
  MAX_ADDRESSES,
  normalizeCustomerEmail,
  passwordProblem,
  registrationProblem,
  toAccountOrder,
  type Address,
  type CustomerSession,
} from "@/domain/customer/customer";
import { CUSTOMER_DB_KEY, CUSTOMER_SESSION_KEY } from "@/infrastructure/storage-keys";
import type { DemoStore } from "./demo-store";

type StoredAccount = CustomerSession & { passwordHash: string; addresses: Address[] };
type CustomerDb = { accounts: StoredAccount[]; pendingReset: string | null };

async function hashPassword(email: string, password: string): Promise<string> {
  const bytes = new TextEncoder().encode(`${email}:${password}`);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

const WRONG = "Correo o clave incorrectos.";

/**
 * Cuentas de cliente simuladas en localStorage (solo demo: no hay servidor).
 * Sus datos no se mezclan con la sesión del panel (`ADMIN_SESSION_KEY`).
 */
export function createDemoCustomerAccount(
  storage: Pick<Storage, "getItem" | "setItem" | "removeItem"> | null,
  store: Pick<DemoStore, "read">,
  newId: () => string = () => crypto.randomUUID(),
): CustomerAccount {
  function read(): CustomerDb {
    try {
      const value: unknown = JSON.parse(storage?.getItem(CUSTOMER_DB_KEY) ?? "null");
      const record = value as Partial<CustomerDb> | null;
      return { accounts: Array.isArray(record?.accounts) ? record.accounts : [], pendingReset: record?.pendingReset ?? null };
    } catch {
      return { accounts: [], pendingReset: null };
    }
  }
  const write = (db: CustomerDb) => storage?.setItem(CUSTOMER_DB_KEY, JSON.stringify(db));
  const sessionOf = ({ id, email, name, phone }: StoredAccount): CustomerSession => ({ id, email, name, phone });
  const signedId = () => storage?.getItem(CUSTOMER_SESSION_KEY) ?? null;

  function current(): { db: CustomerDb; account: StoredAccount } {
    const db = read();
    const account = db.accounts.find((entry) => entry.id === signedId());
    if (!account) throw new Error("Inicia sesión para ver tu cuenta.");
    return { db, account };
  }

  return {
    async register(input) {
      const problem = registrationProblem(input);
      if (problem) throw new Error(problem);
      const email = normalizeCustomerEmail(input.email);
      const db = read();
      if (db.accounts.some((entry) => entry.email === email)) {
        throw new Error("Ese correo ya tiene cuenta. Inicia sesión.");
      }
      const account: StoredAccount = {
        id: newId(),
        email,
        name: input.name.trim(),
        phone: "",
        passwordHash: await hashPassword(email, input.password),
        addresses: [],
      };
      db.accounts.push(account);
      write(db);
      // Demo: no hay correo que confirmar, así que se entra directamente.
      storage?.setItem(CUSTOMER_SESSION_KEY, account.id);
      return { session: sessionOf(account), needsConfirmation: false };
    },
    async signIn(email, password) {
      const problem = loginProblem(email, password);
      if (problem) throw new Error(problem);
      const clean = normalizeCustomerEmail(email);
      const account = read().accounts.find((entry) => entry.email === clean);
      if (!account || account.passwordHash !== (await hashPassword(clean, password))) throw new Error(WRONG);
      storage?.setItem(CUSTOMER_SESSION_KEY, account.id);
      return sessionOf(account);
    },
    async signOut() {
      storage?.removeItem(CUSTOMER_SESSION_KEY);
    },
    async currentSession() {
      const account = read().accounts.find((entry) => entry.id === signedId());
      return account ? sessionOf(account) : null;
    },
    async requestPasswordReset(email) {
      const clean = normalizeCustomerEmail(email);
      const db = read();
      // Demo: sin correo, el «enlace» es la propia página de restablecer. No revela si la cuenta existe.
      db.pendingReset = db.accounts.some((entry) => entry.email === clean) ? clean : null;
      write(db);
    },
    async updatePassword(password) {
      const problem = passwordProblem(password);
      if (problem) throw new Error(problem);
      const db = read();
      const target = signedId()
        ? db.accounts.find((entry) => entry.id === signedId())
        : db.accounts.find((entry) => entry.email === db.pendingReset);
      if (!target) throw new Error("El enlace para cambiar la clave no es válido o ya caducó.");
      target.passwordHash = await hashPassword(target.email, password);
      db.pendingReset = null;
      write(db);
    },
    async updateProfile(input) {
      const name = input.name.trim();
      const phone = input.phone.trim();
      if (name.length < 2 || name.length > 80) throw new Error("Escribe tu nombre.");
      if (phone.length > 30) throw new Error("El teléfono es demasiado largo.");
      const { db, account } = current();
      account.name = name;
      account.phone = phone;
      write(db);
      return sessionOf(account);
    },
    async listAddresses() {
      return current().account.addresses;
    },
    async saveAddress(input) {
      const checked = checkAddress(input);
      if (!checked.ok) throw new Error(checked.message);
      const { db, account } = current();
      const isNew = !checked.address.id || !account.addresses.some((entry) => entry.id === checked.address.id);
      if (isNew && account.addresses.length >= MAX_ADDRESSES) {
        throw new Error(`Puedes guardar hasta ${MAX_ADDRESSES} direcciones.`);
      }
      const saved: Address = {
        ...checked.address,
        id: isNew ? newId() : (checked.address.id as string),
        // La primera dirección es la predeterminada.
        isDefault: checked.address.isDefault || account.addresses.length === 0,
      };
      const others = account.addresses
        .filter((entry) => entry.id !== saved.id)
        .map((entry) => (saved.isDefault ? { ...entry, isDefault: false } : entry));
      account.addresses = [...others, saved];
      write(db);
      return account.addresses;
    },
    async removeAddress(id) {
      const { db, account } = current();
      const remaining = account.addresses.filter((entry) => entry.id !== id);
      if (remaining.length > 0 && !remaining.some((entry) => entry.isDefault)) {
        remaining[0] = { ...(remaining[0] as Address), isDefault: true };
      }
      account.addresses = remaining;
      write(db);
      return remaining;
    },
    async listOrders() {
      const { account } = current();
      return store
        .read()
        .orders.filter((order) => order.customerEmail.toLowerCase() === account.email)
        .map(toAccountOrder)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    },
    async linkOrders() {
      // Demo: los pedidos se relacionan por el correo, así que no hay nada que vincular.
      return 0;
    },
  };
}
