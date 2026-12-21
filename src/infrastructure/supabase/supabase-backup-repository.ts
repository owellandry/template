import type { BackupRepository } from "@/application/ports/backup-repository";
import { createRepositoryBackup, type BackupSources } from "@/application/backup/repository-backup";

/** En Supabase se exporta todo, pero al importar solo se hace upsert de piezas, proveedores, cupones y ajustes. */
export function createSupabaseBackupRepository(sources: BackupSources): BackupRepository {
  return createRepositoryBackup(sources, "supabase");
}
