import type { Order } from "@/domain/order/order";
import type { Product } from "@/domain/product/product";
import { parseShippingConfig } from "@/domain/shipping/shipping";
import { migrateTheme } from "@/domain/theme/theme";
import { DEMO_VERSION, defaultDemoSettings, type DemoDb } from "./seed";

type Loose = Record<string, unknown>;

function isRecord(value: unknown): value is Loose {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function upgradeProduct(raw: Loose): Product {
  const imageUrl = typeof raw.imageUrl === "string" ? raw.imageUrl : "";
  return {
    ...(raw as unknown as Product),
    archived: raw.archived === true,
    imageUrl,
    images: Array.isArray(raw.images) ? (raw.images as string[]) : imageUrl ? [imageUrl] : [],
    stock: typeof raw.stock === "number" ? raw.stock : null,
    variants: Array.isArray(raw.variants) ? (raw.variants as Product["variants"]) : [],
  };
}

function upgradeOrder(raw: Loose): Order {
  const order = raw as unknown as Order;
  return {
    ...order,
    paymentRef: order.paymentRef ?? "",
    shippingMethod: order.shippingMethod ?? "envio",
    shippingZone: order.shippingZone ?? "peninsula",
    couponCode: order.couponCode ?? "",
    discountCents: order.discountCents ?? 0,
    returnRequest: order.returnRequest ?? null,
    trackingNumber: order.trackingNumber ?? "",
    trackingUrl: order.trackingUrl ?? "",
    trackingCarrier: order.trackingCarrier ?? "",
    supplierSentAt: order.supplierSentAt ?? null,
    items: (order.items ?? []).map((item) => ({
      ...item,
      variantId: item.variantId ?? null,
      variantLabel: item.variantLabel ?? "",
    })),
  };
}

/**
 * Pasa a la forma actual lo que haya guardado el navegador. Devuelve `null` si
 * no se reconoce (versión futura o datos rotos): entonces se vuelve a sembrar.
 * v1 → v2: fotos, stock y variantes en las piezas; cupones, ajustes de envío,
 * descuento y devoluciones en los pedidos.
 */
export function migrateDemoDb(raw: unknown): DemoDb | null {
  if (!isRecord(raw)) return null;
  if (raw.version !== 1 && raw.version !== DEMO_VERSION) return null;
  if (!Array.isArray(raw.products) || !Array.isArray(raw.orders)) return null;
  const settings = isRecord(raw.settings) ? raw.settings : {};
  return {
    version: DEMO_VERSION,
    products: (raw.products as Loose[]).map(upgradeProduct),
    suppliers: Array.isArray(raw.suppliers) ? (raw.suppliers as DemoDb["suppliers"]) : [],
    orders: (raw.orders as Loose[]).map(upgradeOrder),
    coupons: Array.isArray(raw.coupons) ? (raw.coupons as DemoDb["coupons"]) : [],
    settings: {
      shipping: isRecord(settings.shipping)
        ? parseShippingConfig(settings.shipping)
        : defaultDemoSettings().shipping,
      cardEnabled: settings.cardEnabled === true,
      ...(settings.theme !== undefined ? { theme: migrateTheme(settings.theme) } : {}),
    },
    orderEvents: Array.isArray(raw.orderEvents) ? (raw.orderEvents as DemoDb["orderEvents"]) : [],
    invoices: Array.isArray(raw.invoices) ? (raw.invoices as DemoDb["invoices"]) : [],
    invoiceRecords: Array.isArray(raw.invoiceRecords) ? (raw.invoiceRecords as DemoDb["invoiceRecords"]) : [],
  };
}
