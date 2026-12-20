import { demoPassword } from "./brand";
import { assertBuyer, quote } from "./pricing";
import { DEMO_VERSION, freshDb, type DemoDb } from "./seed";
import type {
  CheckoutInput,
  Order,
  OrderStatus,
  Product,
  ProductInput,
  PublicOrder,
  Supplier,
  SupplierInput,
} from "./types";
import { normalizeProduct, normalizeSupplier } from "./validate";

const DB_KEY = "casa-lote-db";
const SESSION_KEY = "casa-lote-admin";

export type Backend = {
  mode: "demo" | "supabase";
  listProducts: () => Promise<Product[]>;
  listSuppliers: () => Promise<Supplier[]>;
  listOrders: () => Promise<Order[]>;
  saveProduct: (input: ProductInput) => Promise<void>;
  deleteProduct: (id: string) => Promise<void>;
  saveSupplier: (input: SupplierInput) => Promise<void>;
  deleteSupplier: (id: string) => Promise<void>;
  placeOrder: (input: CheckoutInput) => Promise<Order>;
  lookupOrder: (number: string, email: string) => Promise<PublicOrder | null>;
  updateOrder: (id: string, patch: { status: OrderStatus; supplierRef: string }) => Promise<void>;
  signIn: (email: string, password: string) => Promise<{ email: string }>;
  signOut: () => Promise<void>;
  currentSession: () => Promise<{ email: string } | null>;
  resetDemo: () => Promise<void>;
};

function memoryStore() {
  let db = freshDb();
  return {
    read: () => db,
    write: (next: DemoDb) => {
      db = next;
    },
  };
}

function browserStore() {
  const memory = memoryStore();
  const storage = openStorage();
  if (!storage) return memory;
  return {
    read(): DemoDb {
      const raw = storage.getItem(DB_KEY);
      if (!raw) {
        const fresh = freshDb();
        storage.setItem(DB_KEY, JSON.stringify(fresh));
        return fresh;
      }
      try {
        const parsed = JSON.parse(raw) as DemoDb;
        if (parsed.version !== DEMO_VERSION || !Array.isArray(parsed.products) || !Array.isArray(parsed.orders)) {
          const fresh = freshDb();
          storage.setItem(DB_KEY, JSON.stringify(fresh));
          return fresh;
        }
        return parsed;
      } catch {
        const fresh = freshDb();
        storage.setItem(DB_KEY, JSON.stringify(fresh));
        return fresh;
      }
    },
    write(next: DemoDb) {
      storage.setItem(DB_KEY, JSON.stringify(next));
    },
  };
}

function openStorage(): Storage | null {
  try {
    if (typeof localStorage === "undefined") return null;
    localStorage.setItem("__casa_lote", "1");
    localStorage.removeItem("__casa_lote");
    return localStorage;
  } catch {
    return null;
  }
}

function toPublic(order: Order): PublicOrder {
  return {
    number: order.number,
    status: order.status,
    createdAt: order.createdAt,
    totalCents: order.totalCents,
    customerName: order.customerName,
    city: order.city,
    items: order.items.map((item) => ({ name: item.name, qty: item.qty })),
  };
}

function nextNumber(orders: Order[]): string {
  const seq = orders.reduce((max, order) => {
    const tail = Number(order.number.split("-").at(-1));
    return Number.isFinite(tail) ? Math.max(max, tail) : max;
  }, 1000);
  const now = new Date();
  const yy = String(now.getUTCFullYear()).slice(2);
  const mm = String(now.getUTCMonth() + 1).padStart(2, "0");
  return `CL-${yy}${mm}-${String(seq + 1).padStart(4, "0")}`;
}

export function createDemoBackend(): Backend {
  const store = browserStore();
  const sessionStorageBin = openStorage();

  function readSession(): { email: string } | null {
    const email = sessionStorageBin?.getItem(SESSION_KEY);
    return email ? { email } : null;
  }

  return {
    mode: "demo",
    async listProducts() {
      return store.read().products;
    },
    async listSuppliers() {
      return store.read().suppliers;
    },
    async listOrders() {
      return [...store.read().orders].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    },
    async saveProduct(input) {
      const db = store.read();
      const normalized = normalizeProduct(input, db.products, db.suppliers);
      if (normalized.id) {
        const index = db.products.findIndex((product) => product.id === normalized.id);
        if (index < 0) throw new Error("Esa pieza ya no está.");
        db.products[index] = { ...db.products[index], ...normalized, id: normalized.id };
      } else {
        db.products.unshift({
          ...normalized,
          id: crypto.randomUUID(),
          createdAt: new Date().toISOString(),
        });
      }
      store.write(db);
    },
    async deleteProduct(id) {
      const db = store.read();
      const used = db.orders.some((order) => order.items.some((item) => item.productId === id));
      if (used) throw new Error("Esa pieza ya está en un pedido. Ocúltala en vez de borrarla.");
      db.products = db.products.filter((product) => product.id !== id);
      store.write(db);
    },
    async saveSupplier(input) {
      const db = store.read();
      const normalized = normalizeSupplier(input);
      if (normalized.id) {
        const index = db.suppliers.findIndex((supplier) => supplier.id === normalized.id);
        if (index < 0) throw new Error("Ese proveedor ya no está.");
        db.suppliers[index] = {
          ...db.suppliers[index],
          ...normalized,
          id: normalized.id,
        };
        if (!normalized.active) {
          db.products = db.products.map((product) =>
            product.supplierId === normalized.id ? { ...product, active: false } : product,
          );
        }
      } else {
        db.suppliers.unshift({
          ...normalized,
          id: crypto.randomUUID(),
          createdAt: new Date().toISOString(),
        });
      }
      store.write(db);
    },
    async deleteSupplier(id) {
      const db = store.read();
      if (db.products.some((product) => product.supplierId === id)) {
        throw new Error("Este proveedor tiene piezas. Archívalo y se ocultarán.");
      }
      db.suppliers = db.suppliers.filter((supplier) => supplier.id !== id);
      store.write(db);
    },
    async placeOrder(input) {
      const buyer = assertBuyer(input);
      const db = store.read();
      const priced = quote(db.products, buyer.items);
      const order: Order = {
        id: crypto.randomUUID(),
        number: nextNumber(db.orders),
        status: "nuevo",
        customerName: buyer.customerName,
        customerEmail: buyer.customerEmail,
        customerPhone: buyer.customerPhone,
        addressLine: buyer.addressLine,
        city: buyer.city,
        postalCode: buyer.postalCode,
        country: buyer.country,
        notes: buyer.notes,
        paymentMethod: buyer.paymentMethod,
        subtotalCents: priced.subtotalCents,
        shippingCents: priced.shippingCents,
        totalCents: priced.totalCents,
        costCents: priced.costCents,
        supplierRef: "",
        createdAt: new Date().toISOString(),
        items: priced.lines.map((line) => ({
          id: crypto.randomUUID(),
          productId: line.product.id,
          supplierId: line.product.supplierId,
          name: line.product.name,
          supplierSku: line.product.supplierSku,
          qty: line.qty,
          unitPriceCents: line.product.priceCents,
          unitCostCents: line.product.costCents,
        })),
      };
      db.orders.unshift(order);
      store.write(db);
      return order;
    },
    async lookupOrder(number, email) {
      const order = store
        .read()
        .orders.find(
          (entry) =>
            entry.number.toUpperCase() === number.trim().toUpperCase() &&
            entry.customerEmail === email.trim().toLowerCase(),
        );
      return order ? toPublic(order) : null;
    },
    async updateOrder(id, patch) {
      const db = store.read();
      const order = db.orders.find((entry) => entry.id === id);
      if (!order) throw new Error("Ese pedido ya no está.");
      order.status = patch.status;
      order.supplierRef = patch.supplierRef.trim().slice(0, 80);
      store.write(db);
    },
    async signIn(email, password) {
      const clean = email.trim().toLowerCase();
      if (!clean.includes("@")) throw new Error("Escribe un correo.");
      if (password !== demoPassword) throw new Error(`En la demo la clave es ${demoPassword}.`);
      sessionStorageBin?.setItem(SESSION_KEY, clean);
      return { email: clean };
    },
    async signOut() {
      sessionStorageBin?.removeItem(SESSION_KEY);
    },
    async currentSession() {
      return readSession();
    },
    async resetDemo() {
      store.write(freshDb());
    },
  };
}
