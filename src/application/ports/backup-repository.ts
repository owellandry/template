import type { BackupFile } from "@/domain/backup/backup";

export type ImportReport = {
  /** `replace` = la demo se sustituye entera; `merge` = Supabase hace upsert. */
  mode: "replace" | "merge";
  products: number;
  suppliers: number;
  coupons: number;
  settings: boolean;
  /** Pedidos que no se importaron (en Supabase nunca se importan). */
  ordersSkipped: number;
  /** Elementos que no se pudieron importar, con el motivo. */
  skipped: string[];
};

export type BackupRepository = {
  export: () => Promise<BackupFile>;
  import: (backup: BackupFile) => Promise<ImportReport>;
};
