# Contrato del cron

Código: `worker/cron.ts`. Las expresiones están en `cloudflare.config.ts` (`triggers.scheduled`) y deben coincidir con `CRON_CLEANUP`, `CRON_REMINDERS` y `CRON_STOCK`.

| Cron (UTC) | Tarea |
|---|---|
| `0 3 * * *` | Limpieza: llama a la RPC `cleanup_expired()` |
| `30 4 * * *` | Sincronización de stock: descarga los feeds CSV de `supplier_feeds` y aplica con `apply_stock_changes` (`docs/proveedores.md`) |
| `0 9 * * *` | Recordatorio de pago: pedidos `nuevo` por `transferencia` con entre 24 h y 7 días, un aviso por pedido (`email:recordatorio_pago:<id>` en KV) |

Ambas necesitan `SUPABASE_SERVICE_ROLE_KEY`; sin él, no hacen nada. Sin KV, el recordatorio se repetiría cada día durante su ventana: usa siempre el KV.

## RPC `public.cleanup_expired()`

Definida en `supabase/schema.sql`. Solo la ejecuta la service role (`revoke` a `public`, `anon` y `authenticated`). Devuelve:

```json
{ "lookup_attempts": 12, "stock_reservations": 0 }
```

- Borra `lookup_attempts` de más de 1 día.
- Si existe `public.stock_reservations`, borra las filas con `expires_at < now()`. Quien cree esa tabla debe llamar a la columna `expires_at`. Si no existe, devuelve `0` sin error.

Probarla: `curl -X POST "$SUPABASE_URL/rest/v1/rpc/cleanup_expired" -H "apikey: $SERVICE_ROLE" -H "Authorization: Bearer $SERVICE_ROLE"`.
