import type {
  SupplierAccount,
  SupplierFeed,
  SupplierOps,
  SupplierPortalGateway,
  SupplierSession,
} from "@/application/ports/supplier-portal";
import { demoPassword } from "@/domain/shared/brand";
import { feedUrlProblem, type StockChange } from "@/domain/supplier/stock-feed";
import { portalOrdersFor, stockTargetsOf, validatePortalUpdate } from "@/domain/supplier/supplier-portal";
import type { DemoStore } from "@/infrastructure/demo/demo-store";
import { seedSuppliers } from "@/infrastructure/demo/seed";
import { SUPPLIER_ACCOUNTS_KEY, SUPPLIER_FEEDS_KEY, SUPPLIER_SESSION_KEY } from "@/infrastructure/storage-keys";

/** Correo de ejemplo ya vinculado al primer taller, para probar el portal sin configurar nada. */
export const DEMO_SUPPLIER_EMAIL = "proveedor@casalote.example";

type StoredAccount = { id: string; email: string; supplierId: string };

function readJson<T>(storage: Storage | null, key: string, fallback: T): T {
  try {
    const raw = storage?.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function accountsOf(storage: Storage | null): StoredAccount[] {
  const stored = readJson<StoredAccount[] | null>(storage, SUPPLIER_ACCOUNTS_KEY, null);
  if (stored) return stored;
  const first = seedSuppliers[0];
  return first ? [{ id: "demo-supplier-account", email: DEMO_SUPPLIER_EMAIL, supplierId: first.id }] : [];
}

function saveAccounts(storage: Storage | null, accounts: StoredAccount[]): void {
  storage?.setItem(SUPPLIER_ACCOUNTS_KEY, JSON.stringify(accounts));
}

/** Operaciones del administrador en la demo: todo en el mismo almacén local. */
export function createDemoSupplierOps(store: DemoStore, storage: Storage | null): SupplierOps {
  function feeds(): SupplierFeed[] {
    return readJson<SupplierFeed[]>(storage, SUPPLIER_FEEDS_KEY, []);
  }
  return {
    mode: "demo",
    async stockTargets(supplierId) {
      return stockTargetsOf(store.read().products, supplierId);
    },
    async applyStock(supplierId, changes: StockChange[]) {
      const db = store.read();
      let count = 0;
      for (const change of changes) {
        for (const product of db.products) {
          if (product.supplierId !== supplierId) continue;
          if (change.kind === "product" && product.id === change.id && product.variants.length === 0) {
            product.stock = change.stockTo;
            product.costCents = change.costTo;
            count += 1;
          }
          if (change.kind === "variant") {
            const variant = product.variants.find((entry) => entry.id === change.id);
            if (variant) {
              variant.stock = change.stockTo;
              variant.costCents = change.costTo;
              count += 1;
            }
          }
        }
      }
      store.write(db);
      return count;
    },
    async getFeed(supplierId) {
      return feeds().find((feed) => feed.supplierId === supplierId) ?? null;
    },
    async saveFeed(supplierId, url, enabled) {
      const problem = feedUrlProblem(url);
      if (problem) throw new Error(problem);
      const next = feeds().filter((feed) => feed.supplierId !== supplierId);
      next.push({ supplierId, url: url.trim(), enabled, lastRunAt: null, lastStatus: "", lastChanges: 0 });
      storage?.setItem(SUPPLIER_FEEDS_KEY, JSON.stringify(next));
    },
    async removeFeed(supplierId) {
      storage?.setItem(SUPPLIER_FEEDS_KEY, JSON.stringify(feeds().filter((feed) => feed.supplierId !== supplierId)));
    },
    async listAccounts(supplierId): Promise<SupplierAccount[]> {
      return accountsOf(storage)
        .filter((account) => account.supplierId === supplierId)
        .map(({ id, email }) => ({ id, email }));
    },
    async linkAccount(email, supplierId) {
      const clean = email.trim().toLowerCase();
      if (!clean.includes("@")) throw new Error("Escribe un correo.");
      const accounts = accountsOf(storage).filter((account) => account.email !== clean);
      accounts.push({ id: crypto.randomUUID(), email: clean, supplierId });
      saveAccounts(storage, accounts);
    },
    async unlinkAccount(accountId) {
      saveAccounts(storage, accountsOf(storage).filter((account) => account.id !== accountId));
    },
  };
}

/** Portal en la demo: la clave es la de la demo y la cuenta tiene que estar vinculada a un taller. */
export function createDemoSupplierPortal(store: DemoStore, storage: Storage | null): SupplierPortalGateway {
  function session(): SupplierSession | null {
    const email = storage?.getItem(SUPPLIER_SESSION_KEY);
    if (!email) return null;
    const account = accountsOf(storage).find((entry) => entry.email === email);
    const supplier = account ? store.read().suppliers.find((entry) => entry.id === account.supplierId) : undefined;
    return account && supplier ? { email, supplierId: supplier.id, supplierName: supplier.name } : null;
  }
  function need(): SupplierSession {
    const current = session();
    if (!current) throw new Error("Tu sesión ha caducado. Vuelve a entrar.");
    return current;
  }
  return {
    mode: "demo",
    async signIn(email, password) {
      const clean = email.trim().toLowerCase();
      if (password !== demoPassword) throw new Error(`En la demo la clave es ${demoPassword}.`);
      const account = accountsOf(storage).find((entry) => entry.email === clean);
      const supplier = account ? store.read().suppliers.find((entry) => entry.id === account.supplierId) : undefined;
      if (!account || !supplier) throw new Error("Esta cuenta no está vinculada a ningún proveedor.");
      storage?.setItem(SUPPLIER_SESSION_KEY, clean);
      return { email: clean, supplierId: supplier.id, supplierName: supplier.name };
    },
    async signOut() {
      storage?.removeItem(SUPPLIER_SESSION_KEY);
    },
    async currentSession() {
      return session();
    },
    async listItems() {
      return stockTargetsOf(store.read().products, need().supplierId);
    },
    async updateItem(update) {
      const checked = validatePortalUpdate(update);
      const { supplierId } = need();
      const db = store.read();
      const product = db.products.find(
        (entry) =>
          entry.supplierId === supplierId &&
          (checked.kind === "product" ? entry.id === checked.id : entry.variants.some((variant) => variant.id === checked.id)),
      );
      if (!product) throw new Error("Esa pieza no es tuya.");
      if (checked.kind === "variant") {
        const variant = product.variants.find((entry) => entry.id === checked.id);
        if (!variant) throw new Error("Esa variante no es tuya.");
        variant.stock = checked.stock;
        variant.costCents = checked.costCents;
      } else {
        if (product.variants.length > 0) throw new Error("Esa pieza tiene variantes: edítalas una a una.");
        product.stock = checked.stock;
        product.costCents = checked.costCents;
      }
      product.leadDays = checked.leadDays;
      store.write(db);
    },
    async listOrders() {
      return portalOrdersFor(store.read().orders, need().supplierId);
    },
  };
}
