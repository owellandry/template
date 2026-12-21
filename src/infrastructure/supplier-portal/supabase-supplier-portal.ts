import type { SupplierOps, SupplierPortalGateway, SupplierSession } from "@/application/ports/supplier-portal";
import type { Order } from "@/domain/order/order";
import { changesPayload, feedUrlProblem, type StockTarget } from "@/domain/supplier/stock-feed";
import { stockTargetsOf, validatePortalUpdate, type PortalOrder } from "@/domain/supplier/supplier-portal";
import { supabase } from "@/infrastructure/supabase/supabase-client";
import { raise } from "@/infrastructure/supabase/supabase-errors";

type ItemRow = {
  kind: "product" | "variant";
  id: string;
  product_id: string;
  product_name: string;
  label: string;
  sku: string;
  stock: number | null;
  cost_cents: number;
  lead_days: number;
};

export function toStockTarget(row: ItemRow): StockTarget {
  return {
    kind: row.kind,
    id: row.id,
    productId: row.product_id,
    productName: row.product_name,
    label: row.label,
    sku: row.sku,
    stock: row.stock,
    costCents: row.cost_cents,
    leadDays: row.lead_days,
  };
}

type PortalOrderRow = {
  id: string;
  number: string;
  status: Order["status"];
  created_at: string;
  customer_name: string;
  address_line: string;
  city: string;
  postal_code: string;
  country: string;
  notes: string;
  items: { id: string; name: string; variant_label: string; sku: string; qty: number }[] | null;
};

export function toPortalOrder(row: PortalOrderRow): PortalOrder {
  return {
    id: row.id,
    number: row.number,
    status: row.status,
    createdAt: row.created_at,
    customerName: row.customer_name,
    addressLine: row.address_line,
    city: row.city,
    postalCode: row.postal_code,
    country: row.country,
    notes: row.notes,
    items: (row.items ?? []).map((item) => ({
      id: item.id,
      name: item.name,
      variantLabel: item.variant_label,
      sku: item.sku,
      qty: item.qty,
    })),
  };
}

async function sessionFromRpc(email: string): Promise<SupplierSession | null> {
  const { data, error } = await supabase().rpc("supplier_portal_session");
  raise(error);
  const row = data as { supplier_id?: string; name?: string } | null;
  return row?.supplier_id ? { email, supplierId: row.supplier_id, supplierName: row.name ?? "" } : null;
}

/** Portal con Supabase Auth: la RLS y las RPC `supplier_*` son las que limitan lo que ve el proveedor. */
export function createSupabaseSupplierPortal(): SupplierPortalGateway {
  return {
    mode: "supabase",
    async signIn(email, password) {
      const db = supabase();
      const auth = await db.auth.signInWithPassword({ email: email.trim().toLowerCase(), password });
      if (auth.error || !auth.data.user) {
        const message = auth.error?.message ?? "No pude entrar.";
        throw new Error(/invalid login/i.test(message) ? "Correo o clave incorrectos." : message);
      }
      const session = await sessionFromRpc(auth.data.user.email ?? email);
      if (!session) {
        await db.auth.signOut();
        throw new Error("Esta cuenta no está vinculada a ningún proveedor.");
      }
      return session;
    },
    async signOut() {
      raise((await supabase().auth.signOut()).error);
    },
    async currentSession() {
      const current = await supabase().auth.getSession();
      const user = current.data.session?.user;
      if (!user) return null;
      try {
        return await sessionFromRpc(user.email ?? "");
      } catch {
        return null;
      }
    },
    async listItems() {
      const { data, error } = await supabase().rpc("supplier_portal_items");
      raise(error);
      return ((data ?? []) as ItemRow[]).map(toStockTarget);
    },
    async updateItem(update) {
      const checked = validatePortalUpdate(update);
      const { error } = await supabase().rpc("supplier_update_stock", {
        p_kind: checked.kind,
        p_id: checked.id,
        p_stock: checked.stock,
        p_cost_cents: checked.costCents,
        p_lead_days: checked.leadDays,
      });
      raise(error);
    },
    async listOrders() {
      const { data, error } = await supabase().rpc("supplier_portal_orders");
      raise(error);
      return ((data ?? []) as PortalOrderRow[]).map(toPortalOrder);
    },
  };
}

type FeedRow = {
  supplier_id: string;
  url: string;
  enabled: boolean;
  last_run_at: string | null;
  last_status: string;
  last_changes: number;
};

/** Operaciones del admin (stock, feeds y cuentas) con la sesión del admin y las RPC de solo admin. */
export function createSupabaseSupplierOps(): SupplierOps {
  return {
    mode: "supabase",
    async stockTargets(supplierId) {
      const { data, error } = await supabase()
        .from("products")
        .select("id,name,supplier_id,supplier_sku,stock,cost_cents,lead_days,archived,product_variants(id,size,color,supplier_sku,stock,cost_cents)")
        .eq("supplier_id", supplierId)
        .eq("archived", false)
        .limit(5000);
      raise(error);
      type Row = {
        id: string;
        name: string;
        supplier_id: string;
        supplier_sku: string;
        stock: number | null;
        cost_cents: number;
        lead_days: number;
        archived: boolean;
        product_variants: { id: string; size: string; color: string; supplier_sku: string; stock: number | null; cost_cents: number }[];
      };
      return stockTargetsOf(
        ((data ?? []) as Row[]).map((row) => ({
          id: row.id,
          name: row.name,
          supplierId: row.supplier_id,
          supplierSku: row.supplier_sku,
          stock: row.stock,
          costCents: row.cost_cents,
          leadDays: row.lead_days,
          archived: row.archived,
          variants: row.product_variants.map((variant) => ({
            id: variant.id,
            size: variant.size,
            color: variant.color,
            supplierSku: variant.supplier_sku,
            stock: variant.stock,
            costCents: variant.cost_cents,
          })),
        })),
        supplierId,
      );
    },
    async applyStock(supplierId, changes) {
      const { data, error } = await supabase().rpc("apply_stock_changes", {
        p_supplier_id: supplierId,
        p_changes: changesPayload(changes),
        p_source: "manual",
      });
      raise(error);
      return Number(data) || 0;
    },
    async getFeed(supplierId) {
      const { data, error } = await supabase().from("supplier_feeds").select("*").eq("supplier_id", supplierId).maybeSingle();
      raise(error);
      const row = data as FeedRow | null;
      return row
        ? { supplierId: row.supplier_id, url: row.url, enabled: row.enabled, lastRunAt: row.last_run_at, lastStatus: row.last_status, lastChanges: row.last_changes }
        : null;
    },
    async saveFeed(supplierId, url, enabled) {
      const problem = feedUrlProblem(url);
      if (problem) throw new Error(problem);
      const { error } = await supabase().from("supplier_feeds").upsert({ supplier_id: supplierId, url: url.trim(), enabled });
      raise(error);
    },
    async removeFeed(supplierId) {
      raise((await supabase().from("supplier_feeds").delete().eq("supplier_id", supplierId)).error);
    },
    async listAccounts(supplierId) {
      const { data, error } = await supabase().rpc("list_supplier_accounts", { p_supplier_id: supplierId });
      raise(error);
      return ((data ?? []) as { id: string; email: string }[]).map((row) => ({ id: row.id, email: row.email }));
    },
    async linkAccount(email, supplierId) {
      raise((await supabase().rpc("link_supplier_account", { p_email: email, p_supplier_id: supplierId })).error);
    },
    async unlinkAccount(accountId) {
      raise((await supabase().rpc("unlink_supplier_account", { p_user_id: accountId })).error);
    },
  };
}
