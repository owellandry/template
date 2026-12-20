import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Backend } from "./demo";
import { assertBuyer } from "./pricing";
import type {
  Motif,
  Order,
  OrderItem,
  OrderStatus,
  PaymentMethod,
  Product,
  ProductInput,
  PublicOrder,
  Supplier,
  SupplierInput,
  SupplierStock,
} from "./types";
import { normalizeProduct, normalizeSupplier } from "./validate";

type ProductRow = {
  id: string;
  supplier_id: string;
  name: string;
  slug: string;
  description: string;
  category: string;
  image_url: string;
  motif: Motif;
  swatch: string;
  supplier_sku: string;
  cost_cents: number;
  price_cents: number;
  lead_days: number;
  supplier_stock: SupplierStock;
  active: boolean;
  featured: boolean;
  created_at: string;
};

type SupplierRow = {
  id: string;
  name: string;
  contact_email: string;
  country: string;
  lead_days: number;
  notes: string;
  active: boolean;
  created_at: string;
};

type ItemRow = {
  id: string;
  product_id: string;
  supplier_id: string;
  name: string;
  supplier_sku: string;
  qty: number;
  unit_price_cents: number;
  unit_cost_cents: number;
};

type OrderRow = {
  id: string;
  number: string;
  status: OrderStatus;
  customer_name: string;
  customer_email: string;
  customer_phone: string;
  address_line: string;
  city: string;
  postal_code: string;
  country: string;
  notes: string;
  payment_method: PaymentMethod;
  subtotal_cents: number;
  shipping_cents: number;
  total_cents: number;
  cost_cents: number;
  supplier_ref: string;
  created_at: string;
  order_items?: ItemRow[];
  items?: ItemRow[];
};

let client: SupabaseClient | null = null;

export function shopMode(): "demo" | "supabase" {
  const url = import.meta.env.VITE_SUPABASE_URL?.trim() ?? "";
  const key = import.meta.env.VITE_SUPABASE_ANON_KEY?.trim() ?? "";
  if (!url || !key || !url.startsWith("https://") || url.includes("TU_PROYECTO")) return "demo";
  return "supabase";
}

function supabase(): SupabaseClient {
  if (client) return client;
  const url = import.meta.env.VITE_SUPABASE_URL?.trim() ?? "";
  const key = import.meta.env.VITE_SUPABASE_ANON_KEY?.trim() ?? "";
  client = createClient(url, key, {
    auth: { persistSession: true, autoRefreshToken: true },
  });
  return client;
}

function friendly(message: string, code?: string): Error {
  if (code === "23503") {
    return new Error("No se puede borrar porque ya está en un pedido o tiene piezas.");
  }
  if (code === "23505") return new Error("Ya hay otra ficha con ese enlace.");
  if (/relation|schema cache|does not exist/i.test(message)) {
    return new Error("Supabase responde, pero faltan las tablas. Ejecuta supabase/schema.sql en el editor SQL.");
  }
  return new Error(message);
}

function raise(error: { message: string; code?: string } | null): void {
  if (error) throw friendly(error.message, error.code);
}

function toProduct(row: ProductRow): Product {
  return {
    id: row.id,
    supplierId: row.supplier_id,
    name: row.name,
    slug: row.slug,
    description: row.description,
    category: row.category,
    imageUrl: row.image_url ?? "",
    motif: row.motif,
    swatch: row.swatch,
    supplierSku: row.supplier_sku,
    costCents: row.cost_cents,
    priceCents: row.price_cents,
    leadDays: row.lead_days,
    supplierStock: row.supplier_stock,
    active: row.active,
    featured: row.featured,
    createdAt: row.created_at,
  };
}

function toProductRow(product: Product): ProductRow {
  return {
    id: product.id,
    supplier_id: product.supplierId,
    name: product.name,
    slug: product.slug,
    description: product.description,
    category: product.category,
    image_url: product.imageUrl,
    motif: product.motif,
    swatch: product.swatch,
    supplier_sku: product.supplierSku,
    cost_cents: product.costCents,
    price_cents: product.priceCents,
    lead_days: product.leadDays,
    supplier_stock: product.supplierStock,
    active: product.active,
    featured: product.featured,
    created_at: product.createdAt,
  };
}

function toSupplier(row: SupplierRow): Supplier {
  return {
    id: row.id,
    name: row.name,
    contactEmail: row.contact_email,
    country: row.country,
    leadDays: row.lead_days,
    notes: row.notes ?? "",
    active: row.active,
    createdAt: row.created_at,
  };
}

function toItem(row: ItemRow): OrderItem {
  return {
    id: row.id,
    productId: row.product_id,
    supplierId: row.supplier_id,
    name: row.name,
    supplierSku: row.supplier_sku,
    qty: row.qty,
    unitPriceCents: row.unit_price_cents,
    unitCostCents: row.unit_cost_cents,
  };
}

function toOrder(row: OrderRow): Order {
  const items = row.order_items ?? row.items ?? [];
  return {
    id: row.id,
    number: row.number,
    status: row.status,
    customerName: row.customer_name,
    customerEmail: row.customer_email,
    customerPhone: row.customer_phone ?? "",
    addressLine: row.address_line,
    city: row.city,
    postalCode: row.postal_code,
    country: row.country,
    notes: row.notes ?? "",
    paymentMethod: row.payment_method,
    subtotalCents: row.subtotal_cents,
    shippingCents: row.shipping_cents,
    totalCents: row.total_cents,
    costCents: row.cost_cents,
    supplierRef: row.supplier_ref ?? "",
    createdAt: row.created_at,
    items: items.map(toItem),
  };
}

export function createSupabaseBackend(): Backend {
  return {
    mode: "supabase",
    async listProducts() {
      const { data, error } = await supabase()
        .from("products")
        .select("*")
        .order("created_at", { ascending: false });
      raise(error);
      return ((data ?? []) as ProductRow[]).map(toProduct);
    },
    async listSuppliers() {
      const { data, error } = await supabase().from("suppliers").select("*").order("name");
      raise(error);
      return ((data ?? []) as SupplierRow[]).map(toSupplier);
    },
    async listOrders() {
      const { data, error } = await supabase()
        .from("orders")
        .select("*, order_items(*)")
        .order("created_at", { ascending: false });
      raise(error);
      return ((data ?? []) as OrderRow[]).map(toOrder);
    },
    async saveProduct(input: ProductInput) {
      const [productsResult, suppliersResult] = await Promise.all([
        supabase().from("products").select("*"),
        supabase().from("suppliers").select("*"),
      ]);
      raise(productsResult.error);
      raise(suppliersResult.error);
      const products = ((productsResult.data ?? []) as ProductRow[]).map(toProduct);
      const suppliers = ((suppliersResult.data ?? []) as SupplierRow[]).map(toSupplier);
      const normalized = normalizeProduct(input, products, suppliers);
      const id = normalized.id || crypto.randomUUID();
      const previous = products.find((product) => product.id === id);
      const row = toProductRow({
        ...normalized,
        id,
        createdAt: previous?.createdAt ?? new Date().toISOString(),
      });
      const { error } = await supabase().from("products").upsert(row);
      raise(error);
    },
    async deleteProduct(id) {
      const { error } = await supabase().from("products").delete().eq("id", id);
      raise(error);
    },
    async saveSupplier(input: SupplierInput) {
      const normalized = normalizeSupplier(input);
      const id = normalized.id || crypto.randomUUID();
      const existing = await supabase().from("suppliers").select("created_at").eq("id", id).maybeSingle();
      raise(existing.error);
      const createdAt =
        (existing.data as { created_at: string } | null)?.created_at ?? new Date().toISOString();
      const { error } = await supabase()
        .from("suppliers")
        .upsert({
          id,
          name: normalized.name,
          contact_email: normalized.contactEmail,
          country: normalized.country,
          lead_days: normalized.leadDays,
          notes: normalized.notes,
          active: normalized.active,
          created_at: createdAt,
        });
      raise(error);
      if (!normalized.active) {
        const hidden = await supabase().from("products").update({ active: false }).eq("supplier_id", id);
        raise(hidden.error);
      }
    },
    async deleteSupplier(id) {
      const { error } = await supabase().from("suppliers").delete().eq("id", id);
      raise(error);
    },
    async placeOrder(input) {
      const buyer = assertBuyer(input);
      const { data, error } = await supabase().rpc("place_order", {
        payload: {
          customer_name: buyer.customerName,
          customer_email: buyer.customerEmail,
          customer_phone: buyer.customerPhone,
          address_line: buyer.addressLine,
          city: buyer.city,
          postal_code: buyer.postalCode,
          country: buyer.country,
          notes: buyer.notes,
          payment_method: buyer.paymentMethod,
          items: buyer.items.map((item) => ({ product_id: item.productId, qty: item.qty })),
        },
      });
      raise(error);
      return toOrder(data as OrderRow);
    },
    async lookupOrder(number, email) {
      const { data, error } = await supabase().rpc("lookup_order", {
        p_number: number,
        p_email: email,
      });
      raise(error);
      if (!data) return null;
      const row = data as {
        number: string;
        status: OrderStatus;
        created_at: string;
        total_cents: number;
        customer_name: string;
        city: string;
        items: { name: string; qty: number }[];
      };
      const order: PublicOrder = {
        number: row.number,
        status: row.status,
        createdAt: row.created_at,
        totalCents: row.total_cents,
        customerName: row.customer_name,
        city: row.city,
        items: row.items ?? [],
      };
      return order;
    },
    async updateOrder(id, patch) {
      const { error } = await supabase()
        .from("orders")
        .update({ status: patch.status, supplier_ref: patch.supplierRef.trim().slice(0, 80) })
        .eq("id", id);
      raise(error);
    },
    async signIn(email, password) {
      const db = supabase();
      const auth = await db.auth.signInWithPassword({
        email: email.trim().toLowerCase(),
        password,
      });
      if (auth.error || !auth.data.user) {
        const message = auth.error?.message ?? "No pude entrar.";
        if (/invalid login/i.test(message)) throw new Error("Correo o clave incorrectos.");
        if (/email not confirmed/i.test(message)) {
          throw new Error("Confirma el correo antes de entrar. En Supabase puedes desactivar Confirm email mientras pruebas.");
        }
        throw new Error(message);
      }
      const profile = await db.from("profiles").select("role").eq("id", auth.data.user.id).maybeSingle();
      raise(profile.error);
      const role = (profile.data as { role?: string } | null)?.role;
      if (role !== "admin") {
        await db.auth.signOut();
        throw new Error("Esta cuenta no tiene acceso al panel.");
      }
      return { email: auth.data.user.email ?? email };
    },
    async signOut() {
      const { error } = await supabase().auth.signOut();
      raise(error);
    },
    async currentSession() {
      const db = supabase();
      const session = await db.auth.getSession();
      const user = session.data.session?.user;
      if (!user) return null;
      const profile = await db.from("profiles").select("role").eq("id", user.id).maybeSingle();
      if (profile.error || (profile.data as { role?: string } | null)?.role !== "admin") return null;
      return { email: user.email ?? "" };
    },
    async resetDemo() {
      throw new Error("Los datos reales no se restauran desde aquí.");
    },
  };
}
