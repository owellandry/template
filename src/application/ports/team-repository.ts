import type { AdminRole, TeamMember, UserRole } from "@/domain/team/roles";

/**
 * Equipo del panel. Solo un super admin cambia roles (la RPC `set_user_role` lo comprueba en el servidor).
 * El alta de usuarios se hace en Supabase Auth o desde el registro de cliente; aquí solo se promueve.
 */
export type TeamRepository = {
  /** Perfiles con rol admin o super_admin. */
  list: () => Promise<TeamMember[]>;
  setRole: (userId: string, role: UserRole) => Promise<void>;
  /** Busca el usuario por correo y le da el rol. Falla si no se ha registrado. */
  setRoleByEmail: (email: string, role: AdminRole) => Promise<TeamMember>;
};
