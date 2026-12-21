import type { AuthGateway } from "@/application/ports/auth-gateway";
import { supabase } from "./supabase-client";
import { raise } from "./supabase-errors";
import { isAdminRole, type AdminRole } from "@/domain/team/roles";

export function createSupabaseAuth(): AuthGateway {
  return {
    async signIn(email, password) {
      const db = supabase();
      const auth = await db.auth.signInWithPassword({
        email: email.trim().toLowerCase(),
        password,
      });
      if (auth.error || !auth.data.user) {
        const message = auth.error?.message ?? "No pude entrar.";
        if (/invalid login/i.test(message)) throw new Error("Correo o clave incorrectos.");
        if (/email not confirmed/i.test(message)) {
          throw new Error(
            "Confirma el correo antes de entrar. En Supabase puedes desactivar Confirm email mientras pruebas.",
          );
        }
        throw new Error(message);
      }
      const profile = await db.from("profiles").select("role").eq("id", auth.data.user.id).maybeSingle();
      raise(profile.error);
      const role = (profile.data as { role?: string } | null)?.role;
      if (!isAdminRole(role)) {
        await db.auth.signOut();
        throw new Error("Esta cuenta no tiene acceso al panel.");
      }
      return { email: auth.data.user.email ?? email, role: role as AdminRole };
    },
    async signOut() {
      const { error } = await supabase().auth.signOut();
      raise(error);
    },
    async accessToken() {
      const session = await supabase().auth.getSession();
      return session.data.session?.access_token ?? null;
    },
    async currentSession() {
      const db = supabase();
      const session = await db.auth.getSession();
      const user = session.data.session?.user;
      if (!user) return null;
      const profile = await db.from("profiles").select("role").eq("id", user.id).maybeSingle();
      const role = (profile.data as { role?: string } | null)?.role;
      if (profile.error || !isAdminRole(role)) return null;
      return { email: user.email ?? "", role };
    },
  };
}
