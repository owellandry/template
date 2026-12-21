import type { AuditEntry } from "@/domain/audit/audit";

/** Lectura del registro de cambios del panel. La escritura la hacen los triggers (Supabase) o el decorador demo. */
export type AuditRepository = {
  list: () => Promise<AuditEntry[]>;
};
