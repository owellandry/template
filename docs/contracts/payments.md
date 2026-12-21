# Contrato de pagos con tarjeta (Stripe Checkout)

Un único contrato entre la tienda (navegador) y el Worker. Los tipos y constantes compartidos están en `src/domain/payment/contract.ts` y los importan los dos lados:

- Cliente: `src/infrastructure/payments/stripe-gateway.ts` (adaptador del puerto `src/application/ports/payment-gateway.ts`), usado por `CheckoutPage` y `ThanksPage`.
- Worker: `worker/payments-api.ts` y `worker/stripe.ts`. Stripe se llama por la API REST con `fetch`, sin SDK.

Hay tests de integración que ejecutan el adaptador del cliente contra el handler del Worker con Stripe y Supabase falsos (`tests/payments-integration.test.ts`, `tests/payments-worker.test.ts`).

El navegador nunca ve claves de Stripe ni manda importes.

## Activación

El pago con tarjeta está **desactivado** salvo que existan tres secretos del Worker:

| Nombre | Para qué |
| --- | --- |
| `STRIPE_SECRET_KEY` | Clave secreta (`sk_live_…` / `sk_test_…`). |
| `STRIPE_WEBHOOK_SECRET` | Secreto de firma del endpoint de webhook (`whsec_…`). |
| `SUPABASE_SERVICE_ROLE_KEY` | Clave `service_role`, solo para las RPC `mark_order_paid` y `release_unpaid_order`. Nunca en la web ni en variables de Vite. |

La URL de Supabase sale de `SUPABASE_URL` o de la instalación guardada en KV. Declara `CASA_LOTE_FEATURES=payments` al desplegar (mira `docs/deploy.md`) y crea los secretos con `bunx cf workers secrets update NOMBRE`; en local, van en `.dev.vars`. Además, el admin tiene que activar «Ofrecer pago con tarjeta» (`shop_settings.card_enabled`): la tienda solo ofrece «Tarjeta» si eso **y** `GET /api/payments/config` dicen que sí.

## `GET /api/payments/config`

```json
{ "enabled": true }
```

`enabled` es `true` solo si existen los tres secretos. No falla nunca: sin claves responde `200 { "enabled": false }`. (Sustituye al antiguo `/api/payments/status`, que ya no existe.)

## `POST /api/payments/checkout-session`

Petición (`application/json`, mismo origen):

```json
{
  "orderNumber": "CL-2612-1010",
  "email": "ada@example.com",
  "successUrl": "https://tienda.example/gracias/CL-2612-1010?pago=ok",
  "cancelUrl": "https://tienda.example/gracias/CL-2612-1010?pago=cancelado"
}
```

El Worker:

1. Rechaza con `400 invalid_request` si falta un campo, el número no tiene formato válido o `successUrl`/`cancelUrl` no son del origen de la petición ni de `PUBLIC_URL` (evita que un tercero use el endpoint para redirigir a sitios ajenos).
2. Lee el pedido con la service role: `orders` donde `number = orderNumber`. Si no existe **o** el correo no coincide (sin distinguir mayúsculas), `404 order_not_found`, con la misma respuesta en los dos casos.
3. Exige `payment_method = 'tarjeta'` y `status = 'nuevo'`; si no, `409 order_not_payable`.
4. Crea una sesión de Stripe Checkout (`mode: "payment"`) con **una sola línea «Pedido <número>» por `orders.total_cents`**, en la moneda de `shop_settings.currency`. El envío y el descuento ya van dentro del total, así que cualquier importe del cliente se ignora y el cobro coincide con lo que comprueba `mark_order_paid`. Incluye `client_reference_id` y `metadata.order_number` (el número), `customer_email`, las URLs recibidas y `expires_at` = ahora + 31 minutos (Stripe exige ≥ 30).
5. Se puede llamar varias veces por pedido (el cliente cierra Stripe y reintenta desde `/gracias/:número`). El Worker guarda en KV la última sesión (`stripe:latest:<número>`) y expira la anterior; el evento `expired` de una sesión que ya no es la última se ignora, para no liberar un pedido que sigue vivo.
6. Responde `200`:

```json
{ "url": "https://checkout.stripe.com/c/pay/cs_test_…", "sessionId": "cs_test_…" }
```

Errores (forma `PaymentApiError`: `{ "error": <código>, "message": <texto en español> }`; el cliente enseña `message` tal cual):

| Estado | `error` | Cuándo |
| --- | --- | --- |
| 400 / 403 / 413 / 415 | `invalid_request` | Cuerpo inválido, URLs no permitidas, origen distinto, demasiado grande o sin JSON. |
| 404 | `order_not_found` | Pedido o correo incorrectos. |
| 409 | `order_not_payable` | No es de tarjeta, ya no está en `nuevo` o no tiene importe. |
| 429 | `rate_limited` | Límite de peticiones del grupo `payments` (con `Retry-After`). |
| 502 | `provider_error` | Stripe falló. |
| 503 | `stripe_disabled` | Faltan las claves. |

## `POST /api/payments/webhook`

Es el endpoint que se registra en Stripe (Developers → Webhooks) con estos eventos (`STRIPE_WEBHOOK_EVENTS` en el contrato):

| Evento | Qué hace el Worker |
| --- | --- |
| `checkout.session.completed` | Si `payment_status === "paid"`, marca el pedido como pagado. Si es `unpaid` (pago diferido), espera al siguiente evento. |
| `checkout.session.async_payment_succeeded` | Marca como pagado. |
| `checkout.session.async_payment_failed` | Libera el pedido (cancelado + stock devuelto). |
| `checkout.session.expired` | Libera el pedido, salvo que la sesión ya no sea la última de ese pedido. |

Pasos:

1. Verifica `Stripe-Signature` (HMAC-SHA256 sobre `"<t>.<cuerpo crudo>"`, tiempo constante, tolerancia de 5 minutos, varias firmas `v1`). Si falla: `400`.
2. Idempotencia: el id del evento se guarda en KV 7 días; las RPC también son idempotentes.
3. El número de pedido sale de `client_reference_id` (o `metadata.order_number`).
4. Para cobrar llama por RPC (cabeceras `apikey` y `Authorization: Bearer <service_role>`) a `POST {SUPABASE_URL}/rest/v1/rpc/mark_order_paid` con `{ "p_number", "p_payment_ref": <payment_intent>, "p_amount_cents": <amount_total> }`. La función compara con `orders.total_cents` y falla con `amount_mismatch`; pasa `nuevo → pagado` y guarda la referencia en `orders.payment_ref`.
5. Para liberar llama a `rpc/release_unpaid_order` con `{ "p_number" }`: cancela solo si es de tarjeta y sigue en `nuevo`; el trigger de Supabase devuelve el stock y el uso del cupón.

Estas dos funciones solo tienen permiso para `service_role` (ver `supabase/schema.sql`).

Respuesta: `200 { "received": true, "applied": boolean, "duplicate"?: true }`; 200 también en eventos ignorados y en errores de negocio de las RPC (`order_not_found`, `order_not_payable`, `amount_mismatch`), que no tiene sentido reintentar: se registran en el log y, en `amount_mismatch`, en Sentry. Un fallo temporal de Supabase devuelve `5xx` para que Stripe reintente.

El email de «pago recibido» no lo envía este endpoint: lo dispara el Database Webhook de `orders` (mira `docs/contracts/emails.md`).

## Flujo completo

1. El cliente elige «Tarjeta» (solo aparece con `card_enabled` y `config.enabled`).
2. La tienda llama a `place_order` (precios, stock, cupón y envío se recalculan en el servidor) con método `tarjeta` y obtiene el número de pedido.
3. La tienda llama a `POST /api/payments/checkout-session` y redirige a `url`.
4. Si el cliente paga, Stripe envía el webhook y el Worker llama a `mark_order_paid`. Al volver a `/gracias/:número?pago=ok` el estado real lo dicta el webhook (puede tardar unos segundos).
5. Si vuelve con `?pago=cancelado`, `/gracias/:número` le deja reintentar. Si no paga nunca, la sesión caduca a los 31 minutos y `release_unpaid_order` libera el stock.

## Reembolsos

El reembolso de una devolución lo hace el admin en el panel de Stripe; la app solo marca el pedido como `reembolsado` (`resolve_return`).

## Probar

- `stripe listen --forward-to localhost:5173/api/payments/webhook` entrega un `whsec_...` para `.dev.vars`. Usa claves `sk_test_...` y las tarjetas de prueba de Stripe.
- Tests: `createFakeGateway()` (cliente, registra las peticiones) y, para el Worker, `tests/helpers/payments-fakes.ts` (Supabase con estado que replica las RPC, y Stripe falso).
