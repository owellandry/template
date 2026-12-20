# Contrato de pagos con tarjeta (Worker ↔ cliente)

Implementado en `worker/payments-api.ts` y `worker/stripe.ts`. Stripe se llama por la API REST con `fetch`, sin SDK.

## Activación

El pago con tarjeta está **desactivado** salvo que existan los tres secretos del Worker:
`STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET` y `SUPABASE_SERVICE_ROLE_KEY`.
Declara `CASA_LOTE_FEATURES=payments` al desplegar (mira `docs/deploy.md`) y crea los secretos con `bunx cf workers secrets update NOMBRE`.
La service role **nunca** sale del Worker ni va en variables de Vite.

## `GET /api/payments/status`

Respuesta `200`: `{ "enabled": boolean, "provider": "stripe" }`. El cliente lo consulta para decidir si muestra la opción de tarjeta (sin claves, no aparece).

## `POST /api/payments/checkout-session`

Petición JSON (mismo origen):

```json
{ "orderId": "<uuid del pedido ya creado con place_order>", "email": "correo del pedido" }
```

- Los importes se leen de `orders` y `order_items` en Supabase con la service role; **cualquier importe enviado por el cliente se ignora**.
- El correo tiene que coincidir con el del pedido. Si el pedido no existe o el correo no coincide: `404` idéntico.
- Solo pedidos con `status = 'nuevo'`; si no: `409` con `code: "order_not_payable"`.
- La moneda sale de `shop_settings.currency`. Se añade una línea "Envío" si `shipping_cents > 0`.
- `success_url`: `<PUBLIC_URL o origen>/gracias/<número>?pago=ok`; `cancel_url`: `<…>/pago?cancelado=1`.
- Se envía `Idempotency-Key: checkout-<orderId>-<total>`.

Respuestas: `201 { "url": "https://checkout.stripe.com/...", "sessionId": "cs_..." }` (el cliente redirige a `url`), `400` datos inválidos, `404`, `409`, `429`, `502` (`code: "stripe_error"`), `503` (`code: "payments_disabled"`).

## `POST /api/payments/webhook`

Es el endpoint que se registra en Stripe (Developers → Webhooks) para `checkout.session.completed` y `checkout.session.async_payment_succeeded`.

1. Verifica `Stripe-Signature` (HMAC-SHA256 sobre `"<t>.<cuerpo crudo>"`, comparación en tiempo constante, tolerancia de 5 minutos, varias firmas `v1` admitidas). Si falla: `400`.
2. Idempotencia: el id del evento se guarda en KV 7 días; además el `PATCH` solo toca pedidos en `nuevo`.
3. Comprueba `payment_status = "paid"` y que `amount_total` coincide con `orders.total_cents`. Si no coincide, no marca nada y avisa por log y Sentry.
4. Marca el pedido: `status = 'pagado'`.

Responde `200 { "received": true, "applied": boolean }` (200 también en eventos ignorados, para que Stripe no reintente).

El email de "pago recibido" no lo envía este endpoint: lo dispara el Database Webhook de `orders` (mira `docs/contracts/emails.md`).

## Para el cliente (puerto `PaymentGateway`)

Un adaptador `StripeCheckoutGateway` solo necesita: `GET /api/payments/status` para saber si está disponible, `POST /api/payments/checkout-session` tras crear el pedido, y redirigir a `url`. Al volver a `/gracias/:number?pago=ok`, el estado real del pedido lo dicta el webhook (puede tardar unos segundos): muestra "pago en proceso" hasta que el pedido figure como `pagado`.

## Probar en local

`stripe listen --forward-to localhost:5173/api/payments/webhook` entrega un `whsec_...` para `STRIPE_WEBHOOK_SECRET` en `.dev.vars`. Usa claves `sk_test_...` y las tarjetas de prueba de Stripe.
