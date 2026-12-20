import type { ProductRepository } from "@/application/ports/product-repository";
import { normalizeProduct } from "@/domain/product/product-rules";
import type { DemoStore } from "./demo-store";

export function createDemoProductRepository(store: DemoStore): ProductRepository {
  return {
    async list() {
      return store.read().products;
    },
    async save(input) {
      const db = store.read();
      const normalized = normalizeProduct(input, db.products, db.suppliers);
      const variants = normalized.variants.map((variant) => ({
        ...variant,
        id: variant.id || crypto.randomUUID(),
      }));
      if (normalized.id) {
        const index = db.products.findIndex((product) => product.id === normalized.id);
        if (index < 0) throw new Error("Esa pieza ya no está.");
        db.products[index] = { ...db.products[index], ...normalized, variants, id: normalized.id };
      } else {
        db.products.unshift({
          ...normalized,
          variants,
          id: crypto.randomUUID(),
          createdAt: new Date().toISOString(),
        });
      }
      store.write(db);
    },
    async remove(id) {
      const db = store.read();
      const used = db.orders.some((order) => order.items.some((item) => item.productId === id));
      if (used) throw new Error("Esa pieza ya está en un pedido. Ocúltala en vez de borrarla.");
      db.products = db.products.filter((product) => product.id !== id);
      store.write(db);
    },
  };
}
