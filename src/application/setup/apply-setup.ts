import { applyBrand } from "@/domain/shared/brand";
import { applyPayments, applyShop } from "@/domain/shared/shop";
import type { SetupConfig } from "@/domain/setup/setup-config";

/** Vuelca la configuración instalada en los ajustes que lee el dominio. */
export function applySetup(config: SetupConfig): void {
  applyBrand(config.brand);
  applyShop(config.shop);
  applyPayments(config.payments);
}
