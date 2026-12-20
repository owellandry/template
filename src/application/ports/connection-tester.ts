export type ConnectionCheck = {
  id: string;
  label: string;
  ok: boolean;
  detail: string;
};

export type ConnectionReport = {
  ok: boolean;
  /** Resumen en una frase, listo para enseñar. */
  message: string;
  /** Faltan tablas o funciones: hay que ejecutar supabase/schema.sql. */
  schemaMissing: boolean;
  checks: ConnectionCheck[];
};

export type ConnectionTester = (url: string, anonKey: string) => Promise<ConnectionReport>;
