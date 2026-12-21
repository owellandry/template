import type { BackupRepository, ImportReport } from "@/application/ports/backup-repository";
import type { CouponRepository } from "@/application/ports/coupon-repository";
import type { OrderRepository } from "@/application/ports/order-repository";
import type { ProductRepository } from "@/application/ports/product-repository";
import type { SettingsRepository } from "@/application/ports/settings-repository";
import type { SupplierRepository } from "@/application/ports/supplier-repository";
import { buildBackup, type BackupFile } from "@/domain/backup/backup";
import { productToInput } from "@/domain/product/bulk";

export type BackupSources = {
  products: ProductRepository;
  suppliers: SupplierRepository;
  coupons: CouponRepository;
  orders: OrderRepository;
  settings: SettingsRepository;
};

function reason(error: unknown): string {
  return error instanceof Error ? error.message : "error desconocido";
}

/**
 * Respaldo sobre los repositorios (sirve para cualquier backend con datos reales).
 * Importar hace upsert por id, en orden: proveedores, cupones, piezas y ajustes.
 * Los pedidos se exportan pero no se importan.
 */
export function createRepositoryBackup(sources: BackupSources, source: BackupFile["source"], now: () => Date = () => new Date()): BackupRepository {
  return {
    async export() {
      const [products, suppliers, coupons, orders, settings] = await Promise.all([
        sources.products.list(),
        sources.suppliers.list(),
        sources.coupons.list(),
        sources.orders.list(),
        sources.settings.load(),
      ]);
      return buildBackup({ products, suppliers, coupons, orders, settings }, source, now());
    },
    async import(backup): Promise<ImportReport> {
      const skipped: string[] = [];
      const report: ImportReport = {
        mode: "merge",
        products: 0,
        suppliers: 0,
        coupons: 0,
        settings: false,
        ordersSkipped: backup.data.orders.length,
        skipped,
      };
      for (const supplier of backup.data.suppliers) {
        try {
          await sources.suppliers.save({
            id: supplier.id,
            name: supplier.name,
            contactEmail: supplier.contactEmail,
            country: supplier.country,
            leadDays: supplier.leadDays,
            notes: supplier.notes,
            active: supplier.active,
          });
          report.suppliers += 1;
        } catch (error) {
          skipped.push(`Proveedor «${supplier.name}»: ${reason(error)}`);
        }
      }
      for (const coupon of backup.data.coupons) {
        try {
          await sources.coupons.save({
            id: coupon.id,
            code: coupon.code,
            kind: coupon.kind,
            value: coupon.value,
            minSubtotalCents: coupon.minSubtotalCents,
            expiresAt: coupon.expiresAt,
            maxUses: coupon.maxUses,
            active: coupon.active,
          });
          report.coupons += 1;
        } catch (error) {
          skipped.push(`Cupón «${coupon.code}»: ${reason(error)}`);
        }
      }
      for (const product of backup.data.products) {
        try {
          await sources.products.save(productToInput(product));
          report.products += 1;
        } catch (error) {
          skipped.push(`Pieza «${product.name}»: ${reason(error)}`);
        }
      }
      try {
        const current = await sources.settings.load();
        await sources.settings.save({ ...current, ...backup.data.settings });
        report.settings = true;
      } catch (error) {
        skipped.push(`Ajustes: ${reason(error)}`);
      }
      return report;
    },
  };
}
