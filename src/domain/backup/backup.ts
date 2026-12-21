import type { Coupon } from "@/domain/coupon/coupon";
import type { Order } from "@/domain/order/order";
import type { Product } from "@/domain/product/product";
import { parseShippingConfig, type ShippingConfig } from "@/domain/shipping/shipping";
import type { Supplier } from "@/domain/supplier/supplier";
import { migrateTheme, type ThemeConfig } from "@/domain/theme/theme";

/**
 * Respaldo en JSON versionado. Si cambia la forma, sube `BACKUP_VERSION` y añade un paso a
 * `MIGRATIONS`: los respaldos viejos se siguen pudiendo importar.
 */
export const BACKUP_FORMAT = "casa-lote-backup";
export const BACKUP_VERSION = 1;

export type BackupSettings = {
  shipping: ShippingConfig;
  cardEnabled: boolean;
  theme?: ThemeConfig;
};

export type BackupData = {
  products: Product[];
  suppliers: Supplier[];
  coupons: Coupon[];
  settings: BackupSettings;
  orders: Order[];
};

export type BackupFile = {
  format: typeof BACKUP_FORMAT;
  version: number;
  exportedAt: string;
  source: "demo" | "supabase";
  data: BackupData;
};

export function buildBackup(data: BackupData, source: BackupFile["source"], now: Date): BackupFile {
  return { format: BACKUP_FORMAT, version: BACKUP_VERSION, exportedAt: now.toISOString(), source, data: structuredClone(data) };
}

export function serializeBackup(backup: BackupFile): string {
  return `${JSON.stringify(backup, null, 2)}\n`;
}

export function backupFileName(now: Date): string {
  return `casa-lote-respaldo-${now.toISOString().slice(0, 10)}.json`;
}

type Raw = Record<string, unknown>;

function isRecord(value: unknown): value is Raw {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** Cada entrada lleva el JSON de la versión N a la N+1 (antes de validar). Hoy solo existe la 1. */
const MIGRATIONS: Record<number, (raw: Raw) => Raw> = {};

function str(value: unknown): string | null {
  return typeof value === "string" && value.length > 0 ? value : null;
}

function int(value: unknown): number | null {
  return typeof value === "number" && Number.isSafeInteger(value) ? value : null;
}

function upgradeProduct(raw: unknown, index: number): Product | string {
  if (!isRecord(raw)) return `La pieza ${index + 1} no es válida.`;
  const id = str(raw.id);
  const name = str(raw.name);
  const supplierId = str(raw.supplierId);
  if (!id || !name || !supplierId) return `La pieza ${index + 1} no tiene id, nombre o proveedor.`;
  if (int(raw.priceCents) === null || int(raw.costCents) === null) return `La pieza «${name}» no tiene precio o coste válidos.`;
  const imageUrl = typeof raw.imageUrl === "string" ? raw.imageUrl : "";
  return {
    ...(raw as unknown as Product),
    imageUrl,
    images: Array.isArray(raw.images) ? (raw.images as string[]) : imageUrl ? [imageUrl] : [],
    stock: typeof raw.stock === "number" ? raw.stock : null,
    variants: Array.isArray(raw.variants) ? (raw.variants as Product["variants"]) : [],
    archived: raw.archived === true,
    active: raw.active !== false,
    featured: raw.featured === true,
  };
}

function upgradeSupplier(raw: unknown, index: number): Supplier | string {
  if (!isRecord(raw)) return `El proveedor ${index + 1} no es válido.`;
  const id = str(raw.id);
  const name = str(raw.name);
  if (!id || !name) return `El proveedor ${index + 1} no tiene id o nombre.`;
  return { ...(raw as unknown as Supplier), notes: typeof raw.notes === "string" ? raw.notes : "" };
}

function upgradeCoupon(raw: unknown, index: number): Coupon | string {
  if (!isRecord(raw)) return `El cupón ${index + 1} no es válido.`;
  if (!str(raw.id) || !str(raw.code)) return `El cupón ${index + 1} no tiene id o código.`;
  if (raw.kind !== "percent" && raw.kind !== "fixed") return `El cupón «${String(raw.code)}» tiene un tipo desconocido.`;
  return raw as unknown as Coupon;
}

function upgradeOrder(raw: unknown, index: number): Order | string {
  if (!isRecord(raw)) return `El pedido ${index + 1} no es válido.`;
  if (!str(raw.id) || !str(raw.number) || !Array.isArray(raw.items)) return `El pedido ${index + 1} no tiene id, número o líneas.`;
  const order = raw as unknown as Order;
  return {
    ...order,
    paymentRef: order.paymentRef ?? "",
    shippingMethod: order.shippingMethod ?? "envio",
    shippingZone: order.shippingZone ?? "peninsula",
    couponCode: order.couponCode ?? "",
    discountCents: order.discountCents ?? 0,
    returnRequest: order.returnRequest ?? null,
    items: order.items.map((item) => ({ ...item, variantId: item.variantId ?? null, variantLabel: item.variantLabel ?? "" })),
  };
}

function collect<T>(list: unknown, upgrade: (raw: unknown, index: number) => T | string, label: string): { items: T[]; problem: string | null } {
  if (list === undefined) return { items: [], problem: null };
  if (!Array.isArray(list)) return { items: [], problem: `${label}: tiene que ser una lista.` };
  const items: T[] = [];
  for (let i = 0; i < list.length; i += 1) {
    const result = upgrade(list[i], i);
    if (typeof result === "string") return { items: [], problem: result };
    items.push(result);
  }
  return { items, problem: null };
}

export type BackupPreview = {
  products: number;
  suppliers: number;
  coupons: number;
  orders: number;
  exportedAt: string;
  source: BackupFile["source"];
  version: number;
  /** Avisos que no impiden importar. */
  warnings: string[];
};

export type ParsedBackup =
  | { ok: true; backup: BackupFile; preview: BackupPreview }
  | { ok: false; problem: string };

/** Lee y valida un respaldo. Migra versiones anteriores y rechaza las futuras. */
export function parseBackup(text: string): ParsedBackup {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return { ok: false, problem: "El archivo no es un JSON válido." };
  }
  if (!isRecord(raw) || raw.format !== BACKUP_FORMAT) return { ok: false, problem: "Ese archivo no es un respaldo de Casa Lote." };
  let version = typeof raw.version === "number" && Number.isInteger(raw.version) ? raw.version : 0;
  if (version < 1) return { ok: false, problem: "El respaldo no tiene versión." };
  if (version > BACKUP_VERSION) {
    return { ok: false, problem: `El respaldo es de una versión más nueva (${version}). Actualiza la aplicación para importarlo.` };
  }
  let current: Raw = raw;
  while (version < BACKUP_VERSION) {
    const step = MIGRATIONS[version];
    if (!step) return { ok: false, problem: `No sé migrar el respaldo desde la versión ${version}.` };
    current = step(current);
    version += 1;
  }
  const data = isRecord(current.data) ? current.data : null;
  if (!data) return { ok: false, problem: "Al respaldo le falta el bloque de datos." };

  const products = collect(data.products, upgradeProduct, "Piezas");
  const suppliers = collect(data.suppliers, upgradeSupplier, "Proveedores");
  const coupons = collect(data.coupons, upgradeCoupon, "Cupones");
  const orders = collect(data.orders, upgradeOrder, "Pedidos");
  const problem = products.problem ?? suppliers.problem ?? coupons.problem ?? orders.problem;
  if (problem) return { ok: false, problem };

  const settingsRaw = isRecord(data.settings) ? data.settings : {};
  const settings: BackupSettings = {
    shipping: parseShippingConfig(isRecord(settingsRaw.shipping) ? settingsRaw.shipping : undefined),
    cardEnabled: settingsRaw.cardEnabled === true,
    ...(settingsRaw.theme !== undefined ? { theme: migrateTheme(settingsRaw.theme) } : {}),
  };

  const warnings: string[] = [];
  const supplierIds = new Set(suppliers.items.map((entry) => entry.id));
  const orphan = products.items.filter((product) => !supplierIds.has(product.supplierId));
  if (orphan.length > 0) {
    warnings.push(`${orphan.length} pieza(s) apuntan a un proveedor que no está en el respaldo; se omitirán si el proveedor no existe ya.`);
  }
  const slugs = new Set<string>();
  for (const product of products.items) {
    if (slugs.has(product.slug)) warnings.push(`La dirección «${product.slug}» está repetida.`);
    slugs.add(product.slug);
  }

  const backup: BackupFile = {
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    exportedAt: typeof raw.exportedAt === "string" ? raw.exportedAt : "",
    source: raw.source === "supabase" ? "supabase" : "demo",
    data: { products: products.items, suppliers: suppliers.items, coupons: coupons.items, settings, orders: orders.items },
  };
  return {
    ok: true,
    backup,
    preview: {
      products: products.items.length,
      suppliers: suppliers.items.length,
      coupons: coupons.items.length,
      orders: orders.items.length,
      exportedAt: backup.exportedAt,
      source: backup.source,
      version: raw.version as number,
      warnings,
    },
  };
}
