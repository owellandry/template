import type { TeamRepository } from "@/application/ports/team-repository";
import { buildEntry } from "@/domain/audit/audit";
import {
  adminsOf,
  applyRoleChange,
  isAdminRole,
  roleChangeProblem,
  type AdminRole,
  type TeamMember,
  type UserRole,
} from "@/domain/team/roles";
import { isEmail } from "@/domain/shared/text";
import { ADMIN_SESSION_KEY, TEAM_KEY } from "@/infrastructure/storage-keys";
import type { DemoAuditLog } from "./demo-audit";

/** Equipo simulado de la demo. Quien entra en el panel demo es super admin. */
function seedMembers(sessionEmail: string): TeamMember[] {
  return [
    { id: "demo-owner", email: sessionEmail, role: "super_admin", createdAt: "2026-11-02T09:00:00.000Z" },
    { id: "demo-ana", email: "ana.gestion@example.com", role: "admin", createdAt: "2026-11-20T09:00:00.000Z" },
    { id: "demo-luis", email: "luis.clientes@example.com", role: "customer", createdAt: "2026-12-01T09:00:00.000Z" },
  ];
}

function isMember(value: unknown): value is TeamMember {
  if (typeof value !== "object" || value === null) return false;
  const member = value as Record<string, unknown>;
  return (
    typeof member.id === "string" &&
    typeof member.email === "string" &&
    typeof member.createdAt === "string" &&
    (member.role === "super_admin" || member.role === "admin" || member.role === "customer")
  );
}

export function createDemoTeamRepository(
  storage: Storage | null,
  log: DemoAuditLog,
  now: () => Date = () => new Date(),
): TeamRepository {
  let memory: TeamMember[] | null = null;
  const session = () => storage?.getItem(ADMIN_SESSION_KEY) ?? "demo@casa-lote.example";

  function read(): TeamMember[] {
    if (!storage) {
      memory ??= seedMembers(session());
      return memory;
    }
    try {
      const raw = storage.getItem(TEAM_KEY);
      const parsed: unknown = raw ? JSON.parse(raw) : null;
      if (Array.isArray(parsed) && parsed.every(isMember)) return parsed;
    } catch {
      // Datos rotos: se vuelve a sembrar.
    }
    const fresh = seedMembers(session());
    storage.setItem(TEAM_KEY, JSON.stringify(fresh));
    return fresh;
  }
  function write(members: TeamMember[]) {
    if (storage) storage.setItem(TEAM_KEY, JSON.stringify(members));
    else memory = members;
  }

  /** El rol de quien está dentro: el miembro con el correo de la sesión, o super admin si no está. */
  function actorRole(members: TeamMember[]): UserRole {
    const email = session().toLowerCase();
    return members.find((member) => member.email.toLowerCase() === email)?.role ?? "super_admin";
  }

  function audit(target: TeamMember, before: UserRole | null, after: UserRole) {
    log.record(
      buildEntry({
        actor: session(),
        action: before === null ? "create" : "update",
        entity: "profile",
        entityId: target.id,
        label: target.email,
        before: before === null ? null : { role: before },
        after: { role: after },
        now: now(),
      }),
    );
  }

  return {
    async list() {
      return adminsOf(read());
    },
    async setRole(userId, role) {
      const members = read();
      const problem = roleChangeProblem(members, actorRole(members), userId, role);
      if (problem) throw new Error(problem);
      const target = members.find((member) => member.id === userId);
      if (!target) throw new Error("Ese usuario no está en el equipo.");
      write(applyRoleChange(members, userId, role));
      audit(target, target.role, role);
    },
    async setRoleByEmail(email, role: AdminRole) {
      const clean = email.trim().toLowerCase();
      if (!isEmail(clean)) throw new Error("Escribe un correo válido.");
      if (!isAdminRole(role)) throw new Error("Ese rol no existe.");
      const members = read();
      if (actorRole(members) !== "super_admin") throw new Error("Solo un super admin puede cambiar roles.");
      const existing = members.find((member) => member.email.toLowerCase() === clean);
      if (existing) {
        const problem = roleChangeProblem(members, actorRole(members), existing.id, role);
        if (problem) throw new Error(problem);
        write(applyRoleChange(members, existing.id, role));
        audit(existing, existing.role, role);
        return { ...existing, role };
      }
      // En la demo se simula que el usuario se registró.
      const created: TeamMember = { id: crypto.randomUUID(), email: clean, role, createdAt: now().toISOString() };
      write([...members, created]);
      audit(created, null, role);
      return created;
    },
  };
}
