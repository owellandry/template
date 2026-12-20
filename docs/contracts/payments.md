# Contrato de pagos con tarjeta (Stripe Checkout)

La tienda (navegador) y el Worker se reparten el trabajo así:

- **La tienda** crea el pedido con `place_order` (método de pago `tarjeta`, estado `nuevo`) y pide al Worker una sesión de Stripe Checkout. Después redirige al cliente a la URL que le devuelve el Worker.
- **El Worker** (pendiente de implementar) crea la sesión con el importe real del pedido, recibe el webhook de Stripe y marca el pedido como pagado en Supabase.

El navegador nunca ve claves de Stripe ni manda importes. El tipo compartido está en `src/domain/payment/contract.ts` (`CheckoutSessionRequest`, `CheckoutSessionResponse`, `PaymentsConfigResponse`, `PaymentApiError`); el cliente es `src/infrastructure/payments/stripe-gateway.ts` y el puerto es `src/application/ports/payment-gateway.ts`.

## Secretos y variables del Worker

| Nombre | Para qué |
| --- | --- |
| `STRIPE_SECRET_KEY` | Clave secreta (`sk_live_…` / `sk_test_…`). Sin ella, el pago con tarjeta queda desactivado. |
| `STRIPE_WEBHOOK_SECRET` | Secreto de firma del endpoint de webhook (`whsec_…`). |
| `SUPABASE_URL` | URL del proyecto de Supabase. |
| `SUPABASE_SERVICE_ROLE_KEY` | Clave `service_role`, solo para llamar a `mark_order_paid` y `release_unpaid_order`. Nunca en la web. |

Todos son secretos del Worker (`bunx cf workers secrets update NOMBRE`) y, para desarrollo, van en `.dev.vars`. Hay que documentarlos en `.dev.vars.example` y en el README cuando se implemente el endpoint.

## `GET /api/payments/config`

Dice si el pago con tarjeta está disponible. La tienda solo ofrece «Tarjeta» si el admin la activó (`shop_settings.card_enabled`) **y** esto responde `enabled: true`.

```json
{ "enabled": true }
```

`enabled` es `true` solo si existen `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `SUPABASE_URL` y `SUPABASE_SERVICE_ROLE_KEY`. No debe fallar nunca: sin claves responde `200 { "enabled": false }`.

## `POST /api/payments/checkout-session`

Petición (`application/json`):

```json
{
  "orderNumber": "CL-2612-1010",
  "email": "ada@example.com",
  "successUrl": "https://tienda.example/gracias/CL-2612-1010?pago=ok",
  "cancelUrl": "https://tienda.example/gracias/CL-2612-1010?pago=cancelado"
}
```

El Worker tiene que:

1. Rechazar con `400 invalid_request` si falta algún campo o `successUrl`/`cancelUrl` no son del mismo origen que la petición (cabecera `Origin`) o del dominio de la tienda. Evita que un tercero use el endpoint para redirigir a sitios ajenos.
2. Buscar el pedido en Supabase con la clave de servicio: `orders` donde `number = orderNumber` y `customer_email = lower(email)`. El correo hace de segundo factor: si no coincide, `404 order_not_found` (la misma respuesta que si no existe, para no revelar pedidos).
3. Exigir `payment_method = 'tarjeta'` y `status = 'nuevo'`. Si no, `409 order_not_payable`.
4. Crear una sesión de Stripe Checkout (`mode: "payment"`) con **una línea por el total del pedido**, en céntimos y en la moneda de `shop_settings.currency`, leído de `orders.total_cents`. Nunca se acepta un importe del cliente. Sugerencia: una línea «Pedido CL-2612-1010» por `total_cents`, porque el envío y el descuento ya están dentro del total.
   - `client_reference_id` = número de pedido.
   - `metadata.order_number` = número de pedido.
   - `customer_email` = correo del pedido.
   - `success_url` / `cancel_url` = los recibidos.
   - `expires_at` = ahora + 30 minutos como mínimo (Stripe exige ≥ 30 min).
5. Responder `200`:

```json
{ "url": "https://checkout.stripe.com/c/pay/cs_test_…", "sessionId": "cs_test_…" }
```

Errores (`application/json`, forma `PaymentApiError`):

```json
{ "error": "stripe_disabled", "message": "El pago con tarjeta no está disponible." }
```

| Estado | `error` | Cuándo |
| --- | --- | --- |
| 400 | `invalid_request` | Cuerpo inválido o URLs no permitidas. |
| 404 | `order_not_found` | Pedido o correo incorrectos. |
| 409 | `order_not_payable` | No es de tarjeta o ya no está en `nuevo`. |
| 429 | `invalid_request` | Límite de peticiones (como en `/api/setup`). |
| 502 | `provider_error` | Stripe falló. |
| 503 | `stripe_disabled` | Faltan las claves. |

El mensaje (`message`) se enseña tal cual al cliente: en español y sin detalles internos.

Se puede llamar varias veces para el mismo pedido (el cliente cierra Stripe y reintenta desde `/gracias/:número`): cada llamada crea una sesión nueva. Antes de crear otra, expira la anterior si se guardó su id.

## `POST /api/payments/webhook`

Endpoint al que Stripe envía los eventos. **Verifica la firma** `Stripe-Signature` con `STRIPE_WEBHOOK_SECRET` sobre el cuerpo en bruto (sin parsear) y rechaza con `400` si falla. Responde `200` rápido y es idempotente: Stripe repite eventos.

Eventos a suscribir (`STRIPE_WEBHOOK_EVENTS` en el contrato):

| Evento | Qué hacer |
| --- | --- |
| `checkout.session.completed` | Si `payment_status === "paid"`, marcar el pedido como pagado. Si es `unpaid` (pago diferido), esperar al evento siguiente. |
| `checkout.session.async_payment_succeeded` | Marcar como pagado. |
| `checkout.session.async_payment_failed` | Liberar el pedido (cancelarlo y devolver el stock). |
| `checkout.session.expired` | Liberar el pedido (igual que arriba). |

El número de pedido sale de `client_reference_id`.

### Cómo marcar el pedido como pagado

Con la clave `service_role`, llama por RPC a Supabase (`POST {SUPABASE_URL}/rest/v1/rpc/mark_order_paid`, cabeceras `apikey` y `Authorization: Bearer <service_role>`):

```json
{ "p_number": "CL-2612-1010", "p_payment_ref": "pi_3Abc…", "p_amount_cents": 2690 }
```

- `p_payment_ref`: el `payment_intent` de la sesión. Se guarda en `orders.payment_ref` y lo ve el admin.
- `p_amount_cents`: `amount_total` de la sesión de Stripe. La función **compara con `orders.total_cents`** y falla con `amount_mismatch` si no coinciden.
- Pasa el pedido de `nuevo` a `pagado`. Si ya estaba pagado no hace nada (idempotente) y devuelve `{ "number", "status", "payment_ref" }`.
- Errores (mensaje del error de Postgres): `order_not_found`, `order_not_payable` (el pedido no es de tarjeta), `amount_mismatch`. Ante `amount_mismatch` no reintentes: registra el caso y avisa al admin.

Para pagos fallidos o sesiones caducadas, `POST /rest/v1/rpc/release_unpaid_order` con `{ "p_number": "CL-2612-1010" }`. Cancela el pedido solo si es de tarjeta y sigue en `nuevo`; el trigger de Supabase devuelve el stock y el uso del cupón. Es idempotente.

Estas dos funciones solo tienen permiso para `service_role` (ver `supabase/schema.sql`); `anon` y `authenticated` no pueden llamarlas.

## Flujo completo

1. El cliente elige «Tarjeta» (solo aparece si `card_enabled` y `GET /api/payments/config` dice `enabled`).
2. La tienda llama a `place_order` (precios, stock, cupón y envío se recalculan en el servidor) y obtiene el número de pedido.
3. La tienda llama a `POST /api/payments/checkout-session` y redirige a `url`.
4. Si el cliente paga, Stripe envía el webhook y el Worker llama a `mark_order_paid`. La tienda lo vuelve a ver como «Pagado» en el seguimiento.
5. Si el cliente vuelve con `?pago=cancelado`, la página `/gracias/:número` le deja reintentar. Si no paga nunca, la sesión caduca y `release_unpaid_order` libera el stock.

## Reembolsos

El reembolso de una devolución lo hace el admin en el panel de Stripe; la app solo marca el pedido como `reembolsado` (`resolve_return`). Un futuro endpoint del Worker podría lanzar el reembolso (`POST /api/payments/refund`), pero no forma parte de este contrato.

## Probar sin Stripe

`createFakeGateway()` (en `src/infrastructure/payments/stripe-gateway.ts`) es el doble para tests: registra las peticiones y devuelve una URL falsa. Para probar el Worker sin red, mockea `fetch` hacia Stripe y hacia Supabase.
