import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { supabaseSettings } from "./supabase-config";

let client: SupabaseClient | null = null;

export function supabase(): SupabaseClient {
  if (client) return client;
  const config = supabaseSettings();
  if (!config) throw new Error("Supabase no está configurado. Completa la instalación en /setup.");
  client = createClient(config.url, config.key, {
    auth: { persistSession: true, autoRefreshToken: true },
  });
  return client;
}
