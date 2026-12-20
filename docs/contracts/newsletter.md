# Contrato de la newsletter con doble opt-in

Tipos y rutas compartidos: `src/domain/newsletter/newsletter.ts`. Worker: `worker/newsletter-api.ts`. Plantilla: `renderNewsletterConfirmEmail` en `worker/email-templates.ts`. Cliente: `src/infrastructure/newsletter/`.

## Modos

- **Demo** (localStorage): el alta se guarda ya confirmada (no hay correos). `NewsletterRepository.subscribe` devuelve `{ status: "confirmed" }`.
- **Supabase**: el alta pasa por el Worker y queda `pending` hasta que el suscriptor pulsa el enlace. Devuelve `{ status: "pending" }` y la tienda dice «revisa tu correo».

## `POST /api/newsletter/subscribe`

Petición JSON (mismo origen, con rate limit del grupo `newsletter`, 10/min por IP): `{ "email": "...", "consent": true }`.

1. Valida con `newsletterProblem` (correo válido y casilla marcada; si no, `400 invalid_request`).
2. Llama por RPC (service role) a `newsletter_subscribe(p_email)`: crea la fila con `confirmed_at` vacío y un token aleatorio, o devuelve la existente.
3. Si sigue pendiente y no se envió otro correo a esa dirección en los últimos 10 minutos (KV), envía el correo de confirmación con el `Mailer` (Resend o consola) con dos enlaces: confirmar y darse de baja.
4. Responde siempre `202 { "status": "pending" }`, también si el correo ya estaba confirmado: no se revela quién está en la lista.

Errores (`{ error, message }`): `400 invalid_request`, `429 rate_limited`, `502 provider_error` (el correo no salió), `503 newsletter_disabled` (falta `SUPABASE_SERVICE_ROLE_KEY`; sin ella, el alta con Supabase no está disponible).

## `GET /api/newsletter/confirm?token=` y `GET /api/newsletter/unsubscribe?token=`

Llaman a `newsletter_confirm` / `newsletter_unsubscribe` y redirigen (`302`) a `<PUBLIC_URL o origen>/boletin/confirmado`, `/boletin/baja` o `/boletin/error` (token inválido o ya usado). La baja borra la fila. El token solo viaja por el correo; no es adivinable (2 UUID aleatorios).

Los enlaces de baja se usan con GET para que funcionen desde cualquier cliente de correo; los escáneres de enlaces pueden activarlos, lo que como mucho da de baja a alguien que puede volver a apuntarse.

## Base de datos (`supabase/schema.sql`)

- `newsletter_subscribers` gana la columna `token` (única, secreta).
- **El insert anónimo directo está cerrado** (sin política `insert` ni `grant insert` para `anon`/`authenticated`): cualquiera podría apuntar correos ajenos sin confirmar. Solo el Worker, con la service role, ejecuta `newsletter_subscribe`, `newsletter_confirm` y `newsletter_unsubscribe` (revocadas para `anon` y `authenticated`).
- Los administradores siguen leyendo y borrando (RLS con `is_admin()`).
