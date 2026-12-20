import type { CheckoutInput } from "@/domain/checkout/checkout";
import { createDemoCouponRepository } from "@/infrastructure/demo/demo-coupon-repository";
import { createDemoOrderRepository } from "@/infrastructure/demo/demo-order-repository";
import { createDemoProductRepository } from "@/infrastructure/demo/demo-product-repository";
import { createDemoSettingsRepository } from "@/infrastructure/demo/demo-settings-repository";
import { createDemoStore } from "@/infrastructure/demo/demo-store";
import { seedProducts } from "@/infrastructure/demo/seed";
import { buyer } from "./fixtures";

function seeded(slug: string) {
  const found = seedProducts.find((p) => p.slug === slug);
  if (!found) throw new Error(`falta ${slug} en la semilla`);
  return found;
}

export const soap = seeded("jabon-de-oliva");
export const earrings = seeded("pendientes-de-laton");
export const lamp = seeded("lampara-de-mesa-arcilla");

/** Un almacén demo nuevo (hay que haber instalado localStorage en memoria antes). */
export function demoEnv() {
  const store = createDemoStore();
  return {
    store,
    orders: createDemoOrderRepository(store),
    products: createDemoProductRepository(store),
    coupons: createDemoCouponRepository(store),
    settings: createDemoSettingsRepository(store),
    stockOf: (id: string) => store.read().products.find((p) => p.id === id)?.stock,
    variantStock: (id: string, variantId: string) =>
      store.read().products.find((p) => p.id === id)?.variants.find((v) => v.id === variantId)?.stock,
  };
}

export function order(items: CheckoutInput["items"], overrides: Record<string, unknown> = {}) {
  return buyer({ items, ...overrides }) as CheckoutInput;
}
