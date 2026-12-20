import { supabase } from "./supabase-client";

/** POST al Worker con el JWT del admin. El secreto del webhook nunca llega al navegador. */
export async function adminPost<T = Record<string, unknown>>(path: string, body: Record<string, unknown>): Promise<T> {
  const { data } = await supabase().auth.getSession();
  const token = data.session?.access_token;
  if (!token) throw new Error("Tu sesión ha caducado. Vuelve a entrar.");
  let response: Response;
  try {
    response = await fetch(path, {
      method: "POST",
      headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
      body: JSON.stringify(body),
    });
  } catch {
    throw new Error("No he podido hablar con el servidor.");
  }
  const parsed = (await response.json().catch(() => ({}))) as { error?: string } & Record<string, unknown>;
  if (!response.ok) throw new Error(parsed.error ?? `El servidor respondió ${response.status}.`);
  return parsed as T;
}
