import type { AdminRole } from "@/domain/team/roles";

export type Session = { email: string; role?: AdminRole };

export type AuthGateway = {
  signIn: (email: string, password: string) => Promise<Session>;
  signOut: () => Promise<void>;
  currentSession: () => Promise<Session | null>;
  /** JWT de la sesión actual, para llamar al Worker como admin. Sin sesión real (demo) devuelve null. */
  accessToken?: () => Promise<string | null>;
};
