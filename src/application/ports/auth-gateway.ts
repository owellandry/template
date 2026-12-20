export type Session = { email: string };

export type AuthGateway = {
  signIn: (email: string, password: string) => Promise<Session>;
  signOut: () => Promise<void>;
  currentSession: () => Promise<Session | null>;
};
