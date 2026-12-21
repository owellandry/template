import type { PaymentMethod } from "@/domain/checkout/checkout";
import type { SortKey } from "@/domain/catalog/search";
import type { OrderStatus, ReturnReason } from "@/domain/order/order";
import { t } from "./i18n";

/** Etiquetas de dominio de cara a la tienda, a través del diccionario. El panel usa `@/ui/labels` (español fijo). */
export const statusLabel = (status: OrderStatus) => t(`status.${status}`);
export const statusHint = (status: OrderStatus) => t(`status.${status}.hint`);
export const paymentName = (method: PaymentMethod) => t(`payment.${method}`);
export const returnReasonLabel = (reason: ReturnReason) => t(`return.reason.${reason}`);
export const sortLabel = (key: SortKey) => t(`catalog.sort.${key}`);

export function leadLabel(days: number): string {
  return days === 1 ? t("lead.one") : t("lead.other", { count: days });
}

export function piecesLabel(count: number): string {
  return count === 1 ? t("catalog.count.one") : t("catalog.count.other", { count });
}
