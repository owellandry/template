import type { PaymentSettings, ShippingSettings } from "@/domain/shared/shop";
import type { ShippingConfig } from "@/domain/shipping/shipping";
import type { ThemeConfig } from "@/domain/theme/theme";

/** Ajustes de venta que cambia el admin desde el panel (el resto vive en /setup). */
export type StoreSettings = {
  shipping: ShippingConfig;
  /** El admin ha activado el pago con tarjeta (además hace falta Stripe en el Worker). */
  cardEnabled: boolean;
  /** Tema de la tienda. Sin él, se usa el de fábrica. Al guardar otros ajustes hay que conservarlo. */
  theme?: ThemeConfig;
};

/** Lo que el servidor de datos necesita saber para cobrar: moneda, envío base y métodos de pago. */
export type SaleSettings = { shop: ShippingSettings; payments: PaymentSettings };

export type SettingsRepository = {
  load: () => Promise<StoreSettings>;
  save: (next: StoreSettings) => Promise<void>;
  /** Copia al servidor (`shop_settings`) la moneda, el envío base y los pagos de la instalación. En la demo no hace falta. */
  syncSale: (sale: SaleSettings) => Promise<void>;
};
