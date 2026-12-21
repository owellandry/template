import type { TeamRepository } from "@/application/ports/team-repository";
import { isUserRole, type TeamMember } from "@/domain/team/roles";
import { supabase } from "./supabase-client";
import { raise } from "./supabase-errors";

export type TeamRow = { id: string; email: string; role: string; created_at: string };

export function toMember(row: TeamRow): TeamMember {
  return {
    id: row.id,
    email: row.email,
    role: isUserRole(row.role) ? row.role : "customer",
    createdAt: row.created_at,
  };
}

export function createSupabaseTeamRepository(): TeamRepository {
  return {
    async list() {
      const { data, error } = await supabase().rpc("list_team");
      raise(error);
      return ((data ?? []) as TeamRow[]).map(toMember);
    },
    async setRole(userId, role) {
      const { error } = await supabase().rpc("set_user_role", { p_user_id: userId, p_role: role });
      raise(error);
    },
    async setRoleByEmail(email, role) {
      const { data, error } = await supabase().rpc("set_user_role_by_email", { p_email: email.trim(), p_role: role });
      raise(error);
      return toMember(data as TeamRow);
    },
  };
}
