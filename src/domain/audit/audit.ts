/**
 * Registro de auditoría de los cambios del panel. En Supabase lo rellenan triggers
 * (tabla `audit_log`); en la demo lo escribe un decorador de los repositorios.
 */
export const AUDIT_ENTITIES = ["product", "supplier", "coupon", "settings", "profile", "stock_sync"] as const;
export type AuditEntity = (typeof AUDIT_ENTITIES)[number];
export type AuditAction = "create" | "update" | "delete";

export const entityLabels: Record<AuditEntity, string> = {
  product: "Pieza",
  supplier: "Proveedor",
  coupon: "Cupón",
  settings: "Ajustes",
  profile: "Rol de usuario",
  stock_sync: "Sincronización de stock",
};
export const actionLabels: Record<AuditAction, string> = {
  create: "Creó",
  update: "Cambió",
  delete: "Borró",
};

/** Resumen de cambios: campo → [antes, después] (texto corto). En altas y bajas, campo → valor. */
export type AuditDiff = Record<string, string | [string, string]>;

export type AuditEntry = {
  id: string;
  at: string;
  actor: string;
  action: AuditAction;
  entity: AuditEntity;
  entityId: string;
  /** Nombre legible de lo que cambió (nombre de la pieza, código del cupón…). */
  label: string;
  diff: AuditDiff;
};

export type AuditFilter = {
  entity?: AuditEntity | "";
  action?: AuditAction | "";
  actor?: string;
  from?: string | null;
  to?: string | null;
};

const MAX_VALUE = 80;
const MAX_FIELDS = 12;
/** Campos que no aportan al resumen (ruido o muy largos). */
const IGNORED = new Set(["createdAt", "created_at", "updatedAt", "updated_at", "images", "description", "variants", "id"]);

export function shortValue(value: unknown): string {
  let text: string;
  if (value === null || value === undefined) text = "—";
  else if (typeof value === "string") text = value;
  else text = JSON.stringify(value) ?? String(value);
  return text.length > MAX_VALUE ? `${text.slice(0, MAX_VALUE - 1)}…` : text;
}

type Rec = Record<string, unknown>;

function same(a: unknown, b: unknown): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

/** Qué campos cambiaron entre dos versiones de una entidad. */
export function diffEntities(before: Rec | null, after: Rec | null): AuditDiff {
  const diff: AuditDiff = {};
  if (before && after) {
    for (const key of Object.keys({ ...before, ...after })) {
      if (IGNORED.has(key) || same(before[key], after[key])) continue;
      if (Object.keys(diff).length >= MAX_FIELDS) break;
      diff[key] = [shortValue(before[key]), shortValue(after[key])];
    }
    if (!same(before.variants, after.variants) && Object.keys(diff).length < MAX_FIELDS) {
      diff.variants = [`${Array.isArray(before.variants) ? before.variants.length : 0}`, `${Array.isArray(after.variants) ? after.variants.length : 0}`];
    }
    return diff;
  }
  const only = before ?? after ?? {};
  for (const key of Object.keys(only)) {
    if (IGNORED.has(key)) continue;
    if (Object.keys(diff).length >= MAX_FIELDS) break;
    diff[key] = shortValue(only[key]);
  }
  return diff;
}

export function buildEntry(input: {
  actor: string;
  action: AuditAction;
  entity: AuditEntity;
  entityId: string;
  label: string;
  before: Rec | null;
  after: Rec | null;
  now: Date;
  id?: string;
}): AuditEntry {
  return {
    id: input.id ?? crypto.randomUUID(),
    at: input.now.toISOString(),
    actor: input.actor,
    action: input.action,
    entity: input.entity,
    entityId: input.entityId,
    label: input.label,
    diff: diffEntities(input.before, input.after),
  };
}

export function filterAudit(entries: AuditEntry[], filter: AuditFilter): AuditEntry[] {
  const actor = filter.actor?.trim().toLowerCase();
  const from = filter.from ? `${filter.from}T00:00:00.000Z` : null;
  const to = filter.to ? `${filter.to}T23:59:59.999Z` : null;
  return entries
    .filter((entry) => {
      if (filter.entity && entry.entity !== filter.entity) return false;
      if (filter.action && entry.action !== filter.action) return false;
      if (actor && !entry.actor.toLowerCase().includes(actor)) return false;
      if (from && entry.at < from) return false;
      if (to && entry.at > to) return false;
      return true;
    })
    .sort((a, b) => b.at.localeCompare(a.at));
}

export function isAuditEntity(value: unknown): value is AuditEntity {
  return typeof value === "string" && (AUDIT_ENTITIES as readonly string[]).includes(value);
}
export function isAuditAction(value: unknown): value is AuditAction {
  return value === "create" || value === "update" || value === "delete";
}
