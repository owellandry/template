import type { BackupRepository, ImportReport } from "@/application/ports/backup-repository";
import { buildBackup } from "@/domain/backup/backup";
import { DEMO_VERSION } from "./seed";
import type { DemoStore } from "./demo-store";

/** En la demo, exportar vuelca la base del navegador e importar la sustituye entera. */
export function createDemoBackupRepository(store: DemoStore, now: () => Date = () => new Date()): BackupRepository {
  return {
    async export() {
      const db = store.read();
      return buildBackup(
        { products: db.products, suppliers: db.suppliers, coupons: db.coupons, settings: db.settings, orders: db.orders },
        "demo",
        now(),
      );
    },
    async import(backup): Promise<ImportReport> {
      const { data } = backup;
      store.write({
        version: DEMO_VERSION,
        products: structuredClone(data.products),
        suppliers: structuredClone(data.suppliers),
        orders: structuredClone(data.orders),
        coupons: structuredClone(data.coupons),
        settings: structuredClone(data.settings),
      });
      return {
        mode: "replace",
        products: data.products.length,
        suppliers: data.suppliers.length,
        coupons: data.coupons.length,
        settings: true,
        ordersSkipped: 0,
        skipped: [],
      };
    },
  };
}
