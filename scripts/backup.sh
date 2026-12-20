#!/usr/bin/env bash
# Copia de seguridad lógica de la base de datos de Supabase con pg_dump.
#
# Uso:
#   SUPABASE_DB_URL='postgresql://postgres:CLAVE@db.xxxx.supabase.co:5432/postgres' ./scripts/backup.sh
#
# Variables:
#   SUPABASE_DB_URL  (obligatoria) cadena de conexión de Supabase → Project Settings → Database.
#                    Usa la conexión directa o la del "session pooler"; no la de transacciones.
#   BACKUP_DIR       carpeta de salida (por defecto ./backups)
#   BACKUP_KEEP      cuántas copias conservar (por defecto 14)
#   BACKUP_PASSPHRASE si existe, cifra la copia con gpg (simétrico)
#
# Guarda las copias fuera del repositorio: contienen datos personales de clientes.
set -euo pipefail

: "${SUPABASE_DB_URL:?Falta SUPABASE_DB_URL (cadena de conexión de Postgres)}"
command -v pg_dump >/dev/null 2>&1 || { echo "Falta pg_dump (instala postgresql-client)." >&2; exit 1; }

BACKUP_DIR="${BACKUP_DIR:-./backups}"
BACKUP_KEEP="${BACKUP_KEEP:-14}"
stamp="$(date -u +%Y%m%dT%H%M%SZ)"
file="${BACKUP_DIR}/casa-lote-${stamp}.dump"

mkdir -p "$BACKUP_DIR"
umask 077

# Formato custom (-Fc): comprimido y restaurable con pg_restore, también tabla a tabla.
# Se vuelcan los esquemas de la tienda y los usuarios de auth; storage solo guarda metadatos.
pg_dump "$SUPABASE_DB_URL" \
  --format=custom --no-owner --no-privileges \
  --schema=public --schema=auth \
  --file="$file"

if [ -n "${BACKUP_PASSPHRASE:-}" ]; then
  command -v gpg >/dev/null 2>&1 || { echo "Falta gpg para cifrar." >&2; exit 1; }
  gpg --batch --yes --pinentry-mode loopback --passphrase "$BACKUP_PASSPHRASE" --symmetric --cipher-algo AES256 -o "${file}.gpg" "$file"
  rm -f "$file"
  file="${file}.gpg"
fi

# Rotación: conserva las BACKUP_KEEP más recientes.
ls -1t "$BACKUP_DIR"/casa-lote-* 2>/dev/null | tail -n +"$((BACKUP_KEEP + 1))" | xargs -r rm -f --

echo "Copia creada: $file ($(du -h "$file" | cut -f1))"
