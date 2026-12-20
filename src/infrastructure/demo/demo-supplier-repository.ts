import type { SupplierRepository } from "@/application/ports/supplier-repository";
import { normalizeSupplier } from "@/domain/supplier/supplier-rules";
import type { DemoStore } from "./demo-store";

export function createDemoSupplierRepository(store: DemoStore): SupplierRepository {
  return {
    async list() {
      return store.read().suppliers;
    },
    async save(input) {
      const db = store.read();
      const normalized = normalizeSupplier(input);
      if (normalized.id) {
        const index = db.suppliers.findIndex((supplier) => supplier.id === normalized.id);
        if (index < 0) throw new Error("Ese proveedor ya no está.");
        db.suppliers[index] = {
          ...db.suppliers[index],
          ...normalized,
          id: normalized.id,
        };
        if (!normalized.active) {
          db.products = db.products.map((product) =>
            product.supplierId === normalized.id ? { ...product, active: false } : product,
          );
        }
      } else {
        db.suppliers.unshift({
          ...normalized,
          id: crypto.randomUUID(),
          createdAt: new Date().toISOString(),
        });
      }
      store.write(db);
    },
    async remove(id) {
      const db = store.read();
      if (db.products.some((product) => product.supplierId === id)) {
        throw new Error("Este proveedor tiene piezas. Archívalo y se ocultarán.");
      }
      db.suppliers = db.suppliers.filter((supplier) => supplier.id !== id);
      store.write(db);
    },
  };
}
