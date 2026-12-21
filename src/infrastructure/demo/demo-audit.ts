import type { AuditRepository } from "@/application/ports/audit-repository";
import type { SettingsRepository, StoreSettings } from "@/application/ports/settings-repository";
import { buildEntry, isAuditAction, isAuditEntity, type AuditEntity, type AuditEntry } from "@/domain/audit/audit";
import { ADMIN_SESSION_KEY, AUDIT_KEY } from "@/infrastructure/storage-keys";

const MAX_ENTRIES = 500;

export type DemoAuditLog = {
  read: () => AuditEntry[];
  record: (entry: AuditEntry) => void;
  clear: () => void;
};

function valid(value: unknown): value is AuditEntry {
  if (typeof value !== "object" || value === null) return false;
  const entry = value as Record<string, unknown>;
  return (
    typeof entry.id === "string" &&
    typeof entry.at === "string" &&
    typeof entry.actor === "string" &&
    isAuditAction(entry.action) &&
    isAuditEntity(entry.entity) &&
    typeof entry.entityId === "string" &&
    typeof entry.label === "string" &&
    typeof entry.diff === "object" &&
    entry.diff !== null
  );
}

/** Registro de auditoría de la demo: vive en localStorage (o en memoria sin él), separado de la base demo. */
export function createDemoAuditLog(storage: Storage | null): DemoAuditLog {
  let memory: AuditEntry[] = [];
  function read(): AuditEntry[] {
    if (!storage) return memory;
    try {
      const raw = storage.getItem(AUDIT_KEY);
      const parsed: unknown = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed.filter(valid) : [];
    } catch {
      return [];
    }
  }
  function write(entries: AuditEntry[]) {
    if (storage) storage.setItem(AUDIT_KEY, JSON.stringify(entries));
    else memory = entries;
  }
  return {
    read,
    record(entry) {
      write([entry, ...read()].slice(0, MAX_ENTRIES));
    },
    clear() {
      write([]);
    },
  };
}

export function createDemoAuditRepository(log: DemoAuditLog): AuditRepository {
  return {
    async list() {
      return log.read();
    },
  };
}

export function demoActor(storage: Storage | null): () => string {
  return () => storage?.getItem(ADMIN_SESSION_KEY) ?? "demo";
}

type Crud<T extends { id: string }, I extends { id?: string }> = {
  list: () => Promise<T[]>;
  save: (input: I) => Promise<void>;
  remove: (id: string) => Promise<void>;
};

/** Envuelve un repositorio para dejar rastro de altas, cambios y bajas. El resto de métodos pasan tal cual. */
export function withAudit<T extends { id: string }, I extends { id?: string }, R extends Crud<T, I>>(
  repo: R,
  entity: AuditEntity,
  labelOf: (item: T) => string,
  log: DemoAuditLog,
  actor: () => string,
  now: () => Date = () => new Date(),
): R {
  return {
    ...repo,
    async save(input: I) {
      const before = await repo.list();
      const previous = input.id ? before.find((item) => item.id === input.id) : undefined;
      await repo.save(input);
      const after = await repo.list();
      const saved = previous
        ? after.find((item) => item.id === previous.id)
        : after.find((item) => !before.some((old) => old.id === item.id));
      if (!saved) return;
      log.record(
        buildEntry({
          actor: actor(),
          action: previous ? "update" : "create",
          entity,
          entityId: saved.id,
          label: labelOf(saved),
          before: previous ? (previous as unknown as Record<string, unknown>) : null,
          after: saved as unknown as Record<string, unknown>,
          now: now(),
        }),
      );
    },
    async remove(id: string) {
      const before = (await repo.list()).find((item) => item.id === id);
      await repo.remove(id);
      if (!before) return;
      log.record(
        buildEntry({
          actor: actor(),
          action: "delete",
          entity,
          entityId: id,
          label: labelOf(before),
          before: before as unknown as Record<string, unknown>,
          after: null,
          now: now(),
        }),
      );
    },
  };
}

export function auditedSettings(
  repo: SettingsRepository,
  log: DemoAuditLog,
  actor: () => string,
  now: () => Date = () => new Date(),
): SettingsRepository {
  return {
    ...repo,
    async save(next: StoreSettings) {
      const before = await repo.load();
      await repo.save(next);
      const after = await repo.load();
      const entry = buildEntry({
        actor: actor(),
        action: "update",
        entity: "settings",
        entityId: "shop",
        label: "Ajustes de la tienda",
        before: before as unknown as Record<string, unknown>,
        after: after as unknown as Record<string, unknown>,
        now: now(),
      });
      if (Object.keys(entry.diff).length > 0) log.record(entry);
    },
  };
}
