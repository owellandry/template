import type { SetupConfig } from "@/domain/setup/setup-config";

export type AdminAccount = { email: string; password: string };

export type ProvisionResult = {
  adminReady: boolean;
  settingsSaved: boolean;
};

type Failure = { message: string; code?: string } | null;

/** Lo mínimo que necesita el instalador del cliente de Supabase (facilita probarlo). */
export type ProvisionClient = {
  auth: {
    signUp(credentials: { email: string; password: string }): Promise<{
      data: { session: unknown };
      error: Failure;
    }>;
    signInWithPassword(credentials: { email: string; password: string }): Promise<{
      data: { session: unknown };
      error: Failure;
    }>;
  };
  rpc(name: string, args?: Record<string, unknown>): PromiseLike<{ data: unknown; error: Failure }>;
  from(table: string): {
    upsert(values: Record<string, unknown>): PromiseLike<{ error: Failure }>;
  };
};

export async function createProvisionClient(url: string, anonKey: string): Promise<ProvisionClient> {
  const { createClient } = await import("@supabase/supabase-js");
  return createClient(url, anonKey, { auth: { persistSession: true, autoRefreshToken: true } });
}

export function shopSettingsRow(config: SetupConfig): Record<string, unknown> {
  return {
    id: true,
    currency: config.shop.currency,
    shipping_cents: config.shop.shippingCents,
    free_shipping_from_cents: config.shop.freeShippingFromCents,
    transfer_enabled: config.payments.transferEnabled,
    cod_enabled: config.payments.cashOnDeliveryEnabled,
  };
}

function schemaHint(error: NonNullable<Failure>): Error {
  if (error.code === "PGRST202" || error.code === "PGRST205" || /does not exist|schema cache/i.test(error.message)) {
    return new Error("Faltan elementos del esquema. Ejecuta supabase/schema.sql en el SQL Editor y vuelve a instalar.");
  }
  return new Error(error.message);
}

/**
 * Prepara el proyecto de Supabase antes de bloquear la instalación:
 * crea la cuenta del administrador, la reclama con `claim_first_admin`
 * (solo funciona mientras no exista ningún admin) y escribe `shop_settings`
 * con la sesión de ese admin. Sin administrador no se pueden escribir los
 * ajustes (la tabla es solo para admins): ver el upsert del README.
 */
export async function provisionSupabase(
  config: SetupConfig,
  admin: AdminAccount | null,
  client: ProvisionClient,
): Promise<ProvisionResult> {
  if (!admin) return { adminReady: false, settingsSaved: false };

  const credentials = { email: admin.email.trim(), password: admin.password };
  const signUp = await client.auth.signUp(credentials);
  let hasSession = Boolean(signUp.data.session);
  if (signUp.error && !/already|registered|exists/i.test(signUp.error.message)) {
    throw new Error(`No pude crear la cuenta: ${signUp.error.message}`);
  }
  if (!hasSession) {
    const signIn = await client.auth.signInWithPassword(credentials);
    hasSession = Boolean(signIn.data.session);
    if (!hasSession) {
      throw new Error(
        /confirm/i.test(signIn.error?.message ?? "")
          ? "Supabase pide confirmar el correo antes de entrar. Desactiva «Confirm email» (Authentication → Providers → Email) para la primera instalación, o elige crear el administrador a mano."
          : "No pude entrar con esa cuenta. Si ya existía, revisa la clave.",
      );
    }
  }

  const claim = await client.rpc("claim_first_admin");
  if (claim.error) {
    const alreadyThere = /ya existe/i.test(claim.error.message);
    if (!alreadyThere) throw schemaHint(claim.error);
    const mine = await client.rpc("is_admin");
    if (mine.data !== true) {
      throw new Error(
        "Este proyecto ya tiene un administrador y no es esta cuenta. Entra con la cuenta admin o elige crear el administrador a mano.",
      );
    }
  }

  const saved = await client.from("shop_settings").upsert(shopSettingsRow(config));
  if (saved.error) throw schemaHint(saved.error);
  return { adminReady: true, settingsSaved: true };
}
