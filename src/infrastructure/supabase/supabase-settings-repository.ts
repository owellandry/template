import type { SettingsRepository } from "@/application/ports/settings-repository";
import { parseShippingConfig, shippingConfigProblem } from "@/domain/shipping/shipping";
import { migrateTheme, themeProblem } from "@/domain/theme/theme";

import { supabase } from "./supabase-client";
import { raise } from "./supabase-errors";

type SettingsRow = {
  shipping_cents: number;
  free_shipping_from_cents: number;
  shipping_config: unknown;
  card_enabled: boolean | null;
  theme?: unknown;
};

const BASE_COLUMNS = "shipping_cents, free_shipping_from_cents, shipping_config, card_enabled";

export function createSupabaseSettingsRepository(): SettingsRepository {
  return {
    async load() {
      let result = await supabase().from("shop_settings").select(`${BASE_COLUMNS}, theme`).eq("id", true).maybeSingle();
      if (result.error) {
        // Un esquema anterior a la Fase 3 no tiene la columna `theme`: se sigue sin tema.
        result = await supabase().from("shop_settings").select(BASE_COLUMNS).eq("id", true).maybeSingle();
      }
      raise(result.error);
      const row = result.data as SettingsRow | null;
      const base = {
        shippingCents: row?.shipping_cents ?? 490,
        freeShippingFromCents: row?.free_shipping_from_cents ?? 5000,
      };
      return {
        shipping: parseShippingConfig(row?.shipping_config, base),
        cardEnabled: row?.card_enabled === true,
        ...(row?.theme ? { theme: migrateTheme(row.theme) } : {}),
      };
    },
    async save(next) {
      const problem = shippingConfigProblem(next.shipping);
      if (problem) throw new Error(problem);
      if (next.theme) {
        const themeIssue = themeProblem(next.theme);
        if (themeIssue) throw new Error(themeIssue);
      }
      const { error } = await supabase()
        .from("shop_settings")
        .update({
          shipping_config: next.shipping,
          card_enabled: next.cardEnabled,
          ...(next.theme ? { theme: next.theme } : {}),
          updated_at: new Date().toISOString(),
        })
        .eq("id", true);
      raise(error);
    },
    async syncSale(sale) {
      const { error } = await supabase()
        .from("shop_settings")
        .update({
          currency: sale.shop.currency,
          shipping_cents: sale.shop.shippingCents,
          free_shipping_from_cents: sale.shop.freeShippingFromCents,
          transfer_enabled: sale.payments.transferEnabled,
          cod_enabled: sale.payments.cashOnDeliveryEnabled,
          updated_at: new Date().toISOString(),
        })
        .eq("id", true);
      raise(error);
    },
  };
}
