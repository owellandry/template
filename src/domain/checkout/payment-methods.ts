import type { PaymentMethod } from "@/domain/checkout/checkout";
import type { PaymentSettings } from "@/domain/shared/shop";

/**
 * Métodos que la tienda tiene activos, en el orden en que se muestran.
 * La tarjeta solo aparece si el admin la activa y la pasarela responde
 * (ver `PaymentGateway.isAvailable`): sin claves de Stripe no se ofrece.
 */
export function enabledPaymentMethods(
  settings: PaymentSettings,
  extras: { cardEnabled?: boolean } = {},
): PaymentMethod[] {
  const methods: PaymentMethod[] = [];
  if (settings.transferEnabled) methods.push("transferencia");
  if (settings.cashOnDeliveryEnabled) methods.push("contra_entrega");
  if (extras.cardEnabled) methods.push("tarjeta");
  return methods;
}
