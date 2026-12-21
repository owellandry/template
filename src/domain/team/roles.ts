export const ADMIN_ROLES = ["super_admin", "admin"] as const;
export type AdminRole = (typeof ADMIN_ROLES)[number];
export type UserRole = AdminRole | "customer";
export const USER_ROLES: readonly UserRole[] = ["super_admin", "admin", "customer"];

export const roleLabels: Record<UserRole, string> = {
  super_admin: "Super admin",
  admin: "Admin",
  customer: "Cliente",
};

export type TeamMember = { id: string; email: string; role: UserRole; createdAt: string };

export function isUserRole(value: unknown): value is UserRole {
  return typeof value === "string" && (USER_ROLES as readonly string[]).includes(value);
}

export function isAdminRole(value: unknown): value is AdminRole {
  return value === "admin" || value === "super_admin";
}

/**
 * Comprueba si `actor` puede dejar a `targetId` con `role`. Solo un super admin cambia roles
 * y no puede quedar el proyecto sin ninguno. Devuelve el motivo o null.
 */
export function roleChangeProblem(
  members: TeamMember[],
  actorRole: UserRole | null,
  targetId: string,
  role: UserRole,
): string | null {
  if (actorRole !== "super_admin") return "Solo un super admin puede cambiar roles.";
  if (!isUserRole(role)) return "Ese rol no existe.";
  const target = members.find((member) => member.id === targetId);
  if (!target) return "Ese usuario no está en el equipo.";
  if (target.role === "super_admin" && role !== "super_admin") {
    const others = members.filter((member) => member.role === "super_admin" && member.id !== targetId);
    if (others.length === 0) return "Tiene que quedar al menos un super admin.";
  }
  return null;
}

export function applyRoleChange(members: TeamMember[], targetId: string, role: UserRole): TeamMember[] {
  return members.map((member) => (member.id === targetId ? { ...member, role } : member));
}

/** Los que ven el panel: admins y super admins, super admins primero. */
export function adminsOf(members: TeamMember[]): TeamMember[] {
  return members
    .filter((member) => isAdminRole(member.role))
    .sort((a, b) => (a.role === b.role ? a.email.localeCompare(b.email) : a.role === "super_admin" ? -1 : 1));
}
