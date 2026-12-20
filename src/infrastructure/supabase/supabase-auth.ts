import type { AuthGateway } from "@/application/ports/auth-gateway";
import { supabase } from "./supabase-client";
import { raise } from "./supabase-errors";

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
      if (role !== "admin") {
        await db.auth.signOut();
        throw new Error("Esta cuenta no tiene acceso al panel.");
      }
      return { email: auth.data.user.email ?? email };
    },
    async signOut() {
      const { error } = await supabase().auth.signOut();
      raise(error);
    },
    async currentSession() {
      const db = supabase();
      const session = await db.auth.getSession();
      const user = session.data.session?.user;
      if (!user) return null;
      const profile = await db.from("profiles").select("role").eq("id", user.id).maybeSingle();
      if (profile.error || (profile.data as { role?: string } | null)?.role !== "admin") return null;
      return { email: user.email ?? "" };
    },
  };
}
