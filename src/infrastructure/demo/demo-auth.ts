import type { AuthGateway, Session } from "@/application/ports/auth-gateway";
import { demoPassword } from "@/domain/shared/brand";
import { ADMIN_SESSION_KEY } from "@/infrastructure/storage-keys";

export function createDemoAuth(storage: Storage | null): AuthGateway {
  function readSession(): Session | null {
    const email = storage?.getItem(ADMIN_SESSION_KEY);
    return email ? { email, role: "super_admin" } : null;
  }

  return {
    async signIn(email, password) {
      const clean = email.trim().toLowerCase();
      if (!clean.includes("@")) throw new Error("Escribe un correo.");
      if (password !== demoPassword) throw new Error(`En la demo la clave es ${demoPassword}.`);
      storage?.setItem(ADMIN_SESSION_KEY, clean);
      return { email: clean, role: "super_admin" };
    },
    async signOut() {
      storage?.removeItem(ADMIN_SESSION_KEY);
    },
    async currentSession() {
      return readSession();
    },
  };
}
