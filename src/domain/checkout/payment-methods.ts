import type { PaymentMethod } from "@/domain/checkout/checkout";
import type { PaymentSettings } from "@/domain/shared/shop";

/** Métodos que la tienda tiene activos, en el orden en que se muestran. */
export function enabledPaymentMethods(settings: PaymentSettings): PaymentMethod[] {
  const methods: PaymentMethod[] = [];
  if (settings.transferEnabled) methods.push("transferencia");
  if (settings.cashOnDeliveryEnabled) methods.push("contra_entrega");
  return methods;
}
