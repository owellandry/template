# Contrato de emails transaccionales

Código: `worker/mailer.ts` (puerto `Mailer`: Resend y consola), `worker/email-templates.ts` (plantillas puras) y `worker/emails-api.ts`.

## Eventos

| Evento | Cuándo | Disparador |
|---|---|---|
| `pedido_confirmado` | se crea el pedido | `INSERT` en `orders` |
| `pago_recibido` | `status` pasa a `pagado` | `UPDATE` |
| `pedido_enviado` | `status` pasa a `en_transito` (con seguimiento si el pedido tiene `tracking_number`, `tracking_url`, `tracking_carrier`) | `UPDATE` |
| `pedido_entregado` | `status` pasa a `entregado` | `UPDATE` |
| `devolucion_recibida` | `status` pasa a `devuelto` o `devolucion_recibida`, o llamada directa | `UPDATE` / directa |
| `recordatorio_pago` | lo envía el cron a las 24 h | cron |

Si el esquema todavía no tiene las columnas de seguimiento, el email de envío sale sin ellas.

## `POST /api/emails/order-event`

Autenticación: `Authorization: Bearer <EMAIL_WEBHOOK_SECRET>` o cabecera `x-webhook-secret`. Sin el secreto configurado responde `503`; con uno incorrecto, `401`.

Cuerpos admitidos:

- Payload de un Database Webhook de Supabase (`type`, `record`, `old_record`). Los `UPDATE` sin cambio de estado se ignoran.
- Llamada directa: `{ "event": "pedido_enviado", "orderId": "<uuid>" }`.

El Worker **relee el pedido** de la base de datos (service role): el contenido del payload solo se usa para saber qué evento y qué pedido.

Respuestas: `202 { queued: true }` si hay cola (`EMAIL_QUEUE`), `200 { result: "sent" | "duplicate" | "not_found" }` si se envía directo, `200 { ignored: true }`.

Idempotencia: `email:<evento>:<pedido>` en KV (30 días). La cola reintenta con 60 s de espera si el proveedor falla.

## Configurar el Database Webhook en Supabase

1. Genera un secreto largo (`openssl rand -hex 32`) y guárdalo en el Worker: `bunx cf workers secrets update EMAIL_WEBHOOK_SECRET`. Haz lo mismo con `RESEND_API_KEY` y `SUPABASE_SERVICE_ROLE_KEY`, y define `CASA_LOTE_MAIL_FROM` (por ejemplo `Mi Tienda <pedidos@tu-dominio.com>`, dominio verificado en Resend).
2. En Supabase → Database → Webhooks → **Create a new hook**.
3. Nombre `orders-email`, tabla `public.orders`, eventos **Insert** y **Update**.
4. Tipo **HTTP Request**, método `POST`, URL `https://TU-DOMINIO/api/emails/order-event`.
5. Cabeceras: `Content-Type: application/json` y `Authorization: Bearer <EMAIL_WEBHOOK_SECRET>`.
6. Guarda. Para probar, crea un pedido de prueba y mira `bunx cf workers tail` (o los logs del Worker): verás `email_sent` o `email_queued`.

Sin `RESEND_API_KEY` el adaptador de consola escribe solo el asunto en los logs (con `DEV_MODE` también el texto), así que se puede probar todo el flujo sin enviar nada.

## Endpoints del panel (solo admin)

Los usa el panel con el JWT de Supabase del admin (`Authorization: Bearer <jwt>`, se comprueba `profiles.role = 'admin'`) y exigen mismo origen y `SUPABASE_SERVICE_ROLE_KEY`. Sin sesión de admin responden `401`; sin la clave, `503`. El secreto del webhook no sale del Worker.

- `POST /api/emails/supplier-order` `{ "orderId", "supplierId" }`: envía al correo del taller (`suppliers.contact_email`) las piezas suyas del pedido, sin precios (plantilla `renderSupplierOrderEmail`), y anota `orders.supplier_sent_at`. Se puede repetir. `502` si el proveedor de email falla (no se anota la fecha).
- `POST /api/admin/emails/order-event` `{ "orderId", "event" }`: reenvía al cliente el email de ese evento saltándose la idempotencia de KV.
