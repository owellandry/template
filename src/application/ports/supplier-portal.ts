import type { PortalOrder, PortalUpdate } from "@/domain/supplier/supplier-portal";
import type { StockChange, StockTarget } from "@/domain/supplier/stock-feed";

export type SupplierSession = { email: string; supplierId: string; supplierName: string };

/** Lo que usa el proveedor: su propia sesión y sus datos. Nada de otros proveedores. */
export type SupplierPortalGateway = {
  mode: "demo" | "supabase";
  signIn: (email: string, password: string) => Promise<SupplierSession>;
  signOut: () => Promise<void>;
  currentSession: () => Promise<SupplierSession | null>;
  listItems: () => Promise<StockTarget[]>;
  updateItem: (update: PortalUpdate) => Promise<void>;
  listOrders: () => Promise<PortalOrder[]>;
};

export type SupplierFeed = {
  supplierId: string;
  url: string;
  enabled: boolean;
  lastRunAt: string | null;
  lastStatus: string;
  lastChanges: number;
};

export type SupplierAccount = { id: string; email: string };

/** Operaciones del administrador sobre un proveedor: stock, feed y cuentas del portal. */
export type SupplierOps = {
  mode: "demo" | "supabase";
  stockTargets: (supplierId: string) => Promise<StockTarget[]>;
  applyStock: (supplierId: string, changes: StockChange[]) => Promise<number>;
  getFeed: (supplierId: string) => Promise<SupplierFeed | null>;
  saveFeed: (supplierId: string, url: string, enabled: boolean) => Promise<void>;
  removeFeed: (supplierId: string) => Promise<void>;
  listAccounts: (supplierId: string) => Promise<SupplierAccount[]>;
  linkAccount: (email: string, supplierId: string) => Promise<void>;
  unlinkAccount: (accountId: string) => Promise<void>;
};
