import type { SettingsRepository } from "@/application/ports/settings-repository";
import { parseShippingConfig, shippingConfigProblem } from "@/domain/shipping/shipping";
import { supabase } from "./supabase-client";
import { raise } from "./supabase-errors";

type SettingsRow = {
  shipping_cents: number;
  free_shipping_from_cents: number;
  shipping_config: unknown;
  card_enabled: boolean | null;
};

export function createSupabaseSettingsRepository(): SettingsRepository {
  return {
    async load() {
      const { data, error } = await supabase()
        .from("shop_settings")
        .select("shipping_cents, free_shipping_from_cents, shipping_config, card_enabled")
        .eq("id", true)
        .maybeSingle();
      raise(error);
      const row = data as SettingsRow | null;
      const base = {
        shippingCents: row?.shipping_cents ?? 490,
        freeShippingFromCents: row?.free_shipping_from_cents ?? 5000,
      };
      return {
        shipping: parseShippingConfig(row?.shipping_config, base),
        cardEnabled: row?.card_enabled === true,
      };
    },
    async save(next) {
      const problem = shippingConfigProblem(next.shipping);
      if (problem) throw new Error(problem);
      const { error } = await supabase()
        .from("shop_settings")
        .update({
          shipping_config: next.shipping,
          card_enabled: next.cardEnabled,
          updated_at: new Date().toISOString(),
        })
        .eq("id", true);
      raise(error);
    },
  };
}
