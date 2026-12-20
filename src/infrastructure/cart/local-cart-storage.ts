import type { CartStorage } from "@/application/ports/cart-storage";
import type { CartLine } from "@/domain/cart/cart";
import { CART_KEY } from "@/infrastructure/storage-keys";

export function createLocalCartStorage(): CartStorage {
  return {
    load() {
      try {
        const raw = localStorage.getItem(CART_KEY);
        if (!raw) return [];
        const parsed = JSON.parse(raw) as CartLine[];
        if (!Array.isArray(parsed)) return [];
        return parsed.filter(
          (line) =>
            !!line &&
            typeof line.productId === "string" &&
            (line.variantId === undefined || line.variantId === null || typeof line.variantId === "string") &&
            Number.isInteger(line.qty) &&
            line.qty >= 1 &&
            line.qty <= 20,
        );
      } catch {
        return [];
      }
    },
    save(lines) {
      try {
        localStorage.setItem(CART_KEY, JSON.stringify(lines));
      } catch {
        // En modo privado la cesta se queda solo en memoria.
      }
    },
  };
}
