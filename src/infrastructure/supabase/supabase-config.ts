import { readSetup } from "@/infrastructure/setup/setup-store";

export type SupabaseSettings = { url: string; key: string };

export function supabaseSettings(): SupabaseSettings | null {
  const setup = readSetup();
  if (setup) {
    if (setup.data.mode !== "supabase") return null;
    const url = setup.data.url.trim();
    const key = setup.data.anonKey.trim();
    if (!url || !key) return null;
    return { url, key };
  }

  // Compatibilidad: proyectos configurados por variables de entorno.
  // `import.meta.env` solo existe con Vite: fuera de él (tests en Node) no hay variables.
  const env = import.meta.env as ImportMetaEnv | undefined;
  const url = env?.VITE_SUPABASE_URL?.trim() ?? "";
  const key = env?.VITE_SUPABASE_ANON_KEY?.trim() ?? "";
  if (!url || !key || !url.startsWith("https://") || url.includes("TU_PROYECTO")) return null;
  return { url, key };
}

export function supabaseConfigured(): boolean {
  return supabaseSettings() !== null;
}
