# Backups de Supabase y plan de restauración

Los datos de la tienda (pedidos, clientes, catálogo) viven en Supabase. La configuración de la instalación vive en el KV del Worker y se puede recrear repitiendo `/setup`.

## 1. Copias diarias con `pg_dump`

`scripts/backup.sh` hace un volcado lógico de los esquemas `public` y `auth`:

```bash
export SUPABASE_DB_URL='postgresql://postgres:CLAVE@db.xxxx.supabase.co:5432/postgres'
# Opcional: cifrar con gpg y limitar cuántas copias se guardan.
export BACKUP_PASSPHRASE='frase-larga'
BACKUP_DIR=/ruta/segura BACKUP_KEEP=14 ./scripts/backup.sh
```

- La cadena está en Supabase → Project Settings → Database → Connection string (usa la conexión directa o el session pooler, no el pooler de transacciones). Necesita el cliente de PostgreSQL (`pg_dump`) en la misma versión mayor que tu proyecto o superior.
- Programa el script (cron del servidor o GitHub Actions con un secreto `SUPABASE_DB_URL`) y sube el archivo cifrado a un almacenamiento aparte de Supabase (R2, S3…). Las copias tienen datos personales: cífralas y no las metas en el repositorio.
- Frecuencia recomendada: diaria, y una copia extra antes de cada migración de `supabase/schema.sql`.

## 2. Recuperación a un punto en el tiempo (PITR)

Según tu plan de Supabase:

- **Free**: sin backups descargables ni PITR: depende de tus volcados con `pg_dump`.
- **Pro**: backups diarios gestionados (7 días). Se restauran desde Database → Backups.
- **Pro + add-on PITR** (o superior): restauras a cualquier segundo dentro de la ventana contratada, desde Database → Backups → Point in Time.

Comprueba en tu panel qué incluye tu plan: puede cambiar. Un backup gestionado no sustituye a tus volcados: están en la misma cuenta.

## 3. Restauración

Siempre sobre un proyecto **nuevo y vacío** primero (no sobre producción):

1. Crea un proyecto Supabase nuevo y copia su cadena de conexión en `TARGET_DB_URL`.
2. Si el archivo está cifrado: `gpg --batch --passphrase "$BACKUP_PASSPHRASE" -d copia.dump.gpg > copia.dump`.
3. Restaura: 
   ```bash
   pg_restore --no-owner --no-privileges --clean --if-exists --dbname "$TARGET_DB_URL" copia.dump
   ```
   Los avisos sobre objetos propios de Supabase (extensiones, roles) son normales.
4. Ejecuta `supabase/schema.sql` encima (es idempotente): repone funciones, políticas y grants que `--no-privileges` omite.
5. Verifica: `select count(*) from public.orders;`, `select role, count(*) from public.profiles group by 1;` y que inicias sesión como admin.
6. Para pasar a producción: cambia la URL y la clave anon en `/setup` (o `CASA_LOTE_SUPABASE_URL` / `CASA_LOTE_SUPABASE_ANON_KEY`) y los secretos `SUPABASE_SERVICE_ROLE_KEY`; actualiza el Database Webhook de `orders`.

## 4. Prueba periódica

Una copia que no se ha restaurado no es una copia. Cada trimestre (y tras cambios grandes de esquema):

1. Restaura la última copia en un proyecto temporal siguiendo el apartado 3.
2. Compara recuentos de `orders`, `order_items`, `products` y `profiles` con producción.
3. Apunta fecha, tiempo que tardó y problemas. Borra el proyecto temporal y la copia descifrada.

## 5. Qué hacer ante un incidente

1. Para las escrituras si puedes (pon la tienda en mantenimiento o revoca la clave anon).
2. Decide el punto de restauración (PITR o la última copia buena).
3. Restaura en un proyecto nuevo, verifica y cambia la conexión (apartado 3.6).
4. Revisa los pedidos creados entre la copia y el incidente: los emails y los pagos de Stripe son la fuente para reconstruirlos.
