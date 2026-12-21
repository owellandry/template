import type { AuditRepository } from "@/application/ports/audit-repository";
import { isAuditAction, isAuditEntity, type AuditDiff, type AuditEntry } from "@/domain/audit/audit";
import { supabase } from "./supabase-client";
import { raise } from "./supabase-errors";

export type AuditRow = {
  id: number | string;
  at: string;
  actor: string;
  action: string;
  entity: string;
  entity_id: string;
  label: string;
  diff: unknown;
};

function toDiff(value: unknown): AuditDiff {
  const diff: AuditDiff = {};
  if (typeof value !== "object" || value === null || Array.isArray(value)) return diff;
  for (const [key, entry] of Object.entries(value)) {
    if (typeof entry === "string") diff[key] = entry;
    else if (Array.isArray(entry) && entry.length === 2) diff[key] = [String(entry[0]), String(entry[1])];
  }
  return diff;
}

export function toAuditEntry(row: AuditRow): AuditEntry | null {
  if (!isAuditAction(row.action) || !isAuditEntity(row.entity)) return null;
  return {
    id: String(row.id),
    at: row.at,
    actor: row.actor,
    action: row.action,
    entity: row.entity,
    entityId: row.entity_id,
    label: row.label,
    diff: toDiff(row.diff),
  };
}

const LIMIT = 500;

export function createSupabaseAuditRepository(): AuditRepository {
  return {
    async list() {
      const { data, error } = await supabase()
        .from("audit_log")
        .select("id, at, actor, action, entity, entity_id, label, diff")
        .order("at", { ascending: false })
        .limit(LIMIT);
      raise(error);
      return ((data ?? []) as AuditRow[]).map(toAuditEntry).filter((entry): entry is AuditEntry => entry !== null);
    },
  };
}
