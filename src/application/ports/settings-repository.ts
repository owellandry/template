import type { ShippingConfig } from "@/domain/shipping/shipping";

/** Ajustes de venta que cambia el admin desde el panel (el resto vive en /setup). */
export type StoreSettings = {
  shipping: ShippingConfig;
  /** El admin ha activado el pago con tarjeta (además hace falta Stripe en el Worker). */
  cardEnabled: boolean;
};

export type SettingsRepository = {
  load: () => Promise<StoreSettings>;
  save: (next: StoreSettings) => Promise<void>;
};
