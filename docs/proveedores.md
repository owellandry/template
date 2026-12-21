# Portal de proveedor y sincronización de stock

## Portal (`/proveedor`)

- **Cuentas**: un proveedor entra con una cuenta normal de Supabase Auth cuyo perfil tiene `role = 'supplier'`
  y `supplier_id` (un solo proveedor). El admin la vincula desde **Proveedores → ficha del taller → Cuentas
  del portal** (correo de una cuenta ya registrada). RPC solo admin: `link_supplier_account`,
  `unlink_supplier_account`, `list_supplier_accounts`. Nunca cambia a un admin ni a un super admin.
- **Acceso separado**: `/proveedor/entrar`. El acceso del panel (`/admin/entrar`) sigue rechazando cuentas
  que no son de admin. Comparten el cliente de Supabase y por tanto la sesión del navegador: entrar al portal
  cierra la sesión del panel en ese navegador (usa otro perfil del navegador si haces ambas cosas).
- **Qué ve y qué hace**: sus piezas y variantes (nombre, SKU, stock, coste, plazo; **sin precio de venta**) y
  edita stock, coste y plazo. En una variante, el plazo es el de la pieza completa. Ve los pedidos pagados que
  llevan piezas suyas, solo con sus líneas, destinatario y dirección de entrega (sin importes ni correo del
  cliente).
- **Demo (simulación)**: clave `lote` y el correo `proveedor@casalote.example`, ya vinculado al primer taller.
  Otros correos se vinculan desde la ficha del proveedor. Todo en `localStorage`.

### Políticas y permisos (RLS no se puede testear sin Postgres: esto es lo que hay que comprobar)

| Qué | Cómo se protege |
|---|---|
| Tablas `products`, `product_variants`, `orders`, `order_items`, `suppliers` | Sin cambios: un `supplier` no es `is_admin()`, así que no escribe ni lee pedidos, líneas ni proveedores. La lectura pública de piezas activas ya existía. |
| `profiles` | Política existente: cada uno lee solo su perfil. Nadie escribe `profiles` desde la API (sin `grant`). |
| `supplier_portal_session()`, `supplier_portal_items()`, `supplier_portal_orders()`, `supplier_update_stock(...)` | `security definer`; todas empiezan por `current_supplier_id()` (perfil con rol `supplier`) y lanzan error si es null. Filtran por ese `supplier_id` y devuelven columnas concretas. `execute` solo para `authenticated`. |
| `supplier_update_stock` | Valida rangos (stock 0-100000, coste 0-10.000.000 céntimos, plazo 1-90), comprueba que la fila es del proveedor y **solo toca** `stock`, `cost_cents` y `lead_days`. El trigger de auditoría deja el cambio con el correo del proveedor. |
| Link/unlink/list de cuentas | `is_admin()` obligatorio. |

Pruebas manuales tras ejecutar el esquema: con una cuenta `supplier`, `select * from orders` debe devolver
0 filas, `update products set price_cents = 1` no debe afectar a ninguna, y `supplier_update_stock` sobre una
pieza de otro proveedor debe fallar con «no es tuya».

## Sincronización de stock

Formato CSV `sku;stock;coste` (acepta `;`, `,` o tabulador, cabecera opcional, BOM, comillas, coste con coma o
punto; stock o coste vacío = no tocar). Máximo 512 KB y 5000 filas. El SKU se compara sin distinguir
mayúsculas con el SKU de la pieza (o de la variante, si la pieza las tiene).

- **A mano**: ficha del proveedor → «Subir un CSV a mano». Muestra vista previa (cambios, iguales, SKU
  desconocidos, filas con problemas) y aplica con `apply_stock_changes` (RPC solo admin). Si cambia más del
  60 % del catálogo del taller pide confirmación.
- **Automático**: ficha del proveedor → URL del feed https. Tabla `supplier_feeds` (solo admin: la URL puede
  llevar credenciales). El cron `30 4 * * *` (`worker/stock-sync.ts`) descarga cada feed activo con
  **timeout de 10 s, 512 KB máximo, sin seguir redirecciones y solo https con nombre de dominio**, calcula
  el diff y aplica con la service role (`SUPABASE_SERVICE_ROLE_KEY`, sin ella el cron no hace nada). Un
  feed vacío, roto o sospechoso (> 60 % de cambios) no se aplica y se anota en `last_status`.
- **Registro**: cada carga deja una fila `stock_sync` en `audit_log` (proveedor, origen manual o feed y
  recuento); los cambios masivos no generan una fila por pieza (`casa_lote.skip_audit`). Se ve en
  `/admin/auditoria`.

Fuera de alcance: autenticación del feed más allá de credenciales en la URL, formatos distintos de CSV,
sincronizar precios de venta, reservas de stock y reintentos (el cron de la noche siguiente reintenta).
