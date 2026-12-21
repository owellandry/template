export type AuthTarget = { url: string; anonKey: string };

/** Roles que pueden administrar la tienda. */
export function isAdminRole(role: unknown): boolean {
  return role === "admin" || role === "super_admin";
}

/** Comprueba el JWT de un usuario contra Supabase Auth y exige rol admin o super_admin en `profiles`. */
export async function isAdminJwt(target: AuthTarget, fetchFn: typeof fetch, token: string): Promise<boolean> {
  const headers = { apikey: target.anonKey, authorization: `Bearer ${token}` };
  const userResponse = await fetchFn(`${target.url}/auth/v1/user`, { headers });
  if (!userResponse.ok) return false;
  const user = (await userResponse.json()) as { id?: string };
  if (!user.id || !/^[0-9a-f-]{36}$/i.test(user.id)) return false;
  const profileResponse = await fetchFn(`${target.url}/rest/v1/profiles?select=role&id=eq.${user.id}&limit=1`, { headers });
  if (!profileResponse.ok) return false;
  const rows = (await profileResponse.json()) as Array<{ role?: string }>;
  return isAdminRole(rows[0]?.role);
}

export function bearerToken(request: Request): string | null {
  return /^Bearer\s+(.+)$/i.exec(request.headers.get("authorization") ?? "")?.[1] ?? null;
}
