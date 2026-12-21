# Despliegue: entornos, dominio y previews

Todo se declara en `cloudflare.config.ts`. El entorno se elige con el modo (`--mode`).

| Entorno | Worker | Cómo |
|---|---|---|
| Producción | `casa-lote` | `bun run deploy` (o el workflow, destino `production`) |
| Staging | `casa-lote-staging` | `bunx vite build --mode staging && bunx cf deploy --prebuilt --mode staging` |
| Vista previa | efímero | `bunx cf previews deploy --mode staging`; se borra con `bunx cf previews delete NOMBRE` |

Cada entorno tiene su propio KV, R2 y cola (los nombres llevan el sufijo `-staging`) y sus propios namespaces de rate limit. `--provision` (activo por defecto) crea los recursos que faltan.

## Dominio propio

1. El dominio tiene que estar en tu cuenta de Cloudflare (zona activa).
2. Despliega con `CASA_LOTE_DOMAIN=tienda.ejemplo.com` (y otro distinto para staging, por ejemplo `staging.ejemplo.com`). Cloudflare crea el registro DNS y el certificado.
3. Define `CASA_LOTE_PUBLIC_URL` si quieres que los enlaces de emails y de retorno del pago usen otra URL; por defecto es `https://<dominio>`.
4. Si usas un dominio propio de Supabase, añádelo a `connect-src` en `worker/security.ts` y regenera `public/_headers` con `node --import tsx scripts/sync-headers.mjs`.

## Variables del despliegue

Las lee `cloudflare.config.ts` en el momento de desplegar (en GitHub: Settings → Environments → Variables).

| Variable | Para qué |
|---|---|
| `CASA_LOTE_DOMAIN`, `CASA_LOTE_PUBLIC_URL` | dominio y URL pública |
| `CASA_LOTE_FEATURES` | funciones opcionales: `payments`, `emails`, `queue`, `images`, `sentry`, `stock`, `ai` (separadas por comas) |
| `CASA_LOTE_SUPABASE_URL`, `CASA_LOTE_SUPABASE_ANON_KEY` | opcionales: si faltan, el Worker usa la conexión elegida en `/setup` |
| `CASA_LOTE_MAIL_FROM` | remitente de los emails |
| `CASA_LOTE_ANALYTICS_TOKEN` | token de Cloudflare Web Analytics (público) |
| `APP_VERSION` | versión que muestra `/api/health` (el workflow pone el SHA) |

Cada función declarada **exige** sus secretos. Créalos antes de desplegar con la función activada: `bunx cf workers secrets update NOMBRE`.

| Función | Secretos / bindings |
|---|---|
| base | `SETUP_TOKEN`, KV `SETUP_KV`, rate limit, cron |
| `payments` | `SUPABASE_SERVICE_ROLE_KEY`, `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET` |
| `emails` | `SUPABASE_SERVICE_ROLE_KEY`, `EMAIL_WEBHOOK_SECRET`, `RESEND_API_KEY` |
| `queue` | cola `casa-lote-emails` (productor y consumidor) |
| `images` | bucket R2 `casa-lote-images` |
| `sentry` | `SENTRY_DSN` |
| `stock` | `SUPABASE_SERVICE_ROLE_KEY` (cron de feeds de stock, `docs/proveedores.md`) |
| `ai` | binding `AI` de Workers AI (búsqueda semántica, `docs/search.md`) |

## Workflow de GitHub Actions

`.github/workflows/deploy.yml` es manual (`workflow_dispatch`): Actions → Deploy → Run workflow, y eliges destino (`staging`, `production` o `preview`) y funciones. Pasa lint, typecheck y tests antes de desplegar. Secretos de GitHub necesarios: `CLOUDFLARE_API_TOKEN` y `CLOUDFLARE_ACCOUNT_ID`; variables: `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` y las de la tabla. Crea los entornos `staging` y `production` en GitHub y añade revisores obligatorios a `production`.

## Imágenes en R2 (alternativa a Supabase Storage)

Con `CASA_LOTE_FEATURES=images` el Worker expone:

- `POST /api/images`: cuerpo = bytes de la imagen, cabecera `Authorization: Bearer <JWT de Supabase del admin>`. Solo admin (se valida contra `/auth/v1/user` y `profiles.role`). JPG, PNG, WebP o GIF (se detecta por contenido; SVG se rechaza), máximo 5 MB. Devuelve `{ key, url }` con nombre `products/<hash>.<ext>`.
- `GET /images/products/<hash>.<ext>`: sirve desde R2 con `Cache-Control: public, max-age=31536000, immutable` y `ETag`.

Guarda `url` (relativa, `/images/...`) en `products.image_url`. Es una alternativa a Supabase Storage: usa una u otra, no hace falta ambas. R2 no tiene coste de salida y las imágenes salen del mismo dominio de la tienda; Supabase Storage se gestiona desde el mismo panel que la base de datos.

## Analítica privada

Cloudflare Web Analytics no usa cookies, pero la web solo debe cargarlo con consentimiento. Pon el token en `CASA_LOTE_ANALYTICS_TOKEN` (variable `CF_ANALYTICS_TOKEN` del Worker, visible en `/api/health` solo como `analytics: true`). La CSP ya permite `https://static.cloudflareinsights.com` y `https://cloudflareinsights.com`. El token llega a la interfaz por `GET /api/public-config` (`{ "analyticsToken": "..." }`, solo si tiene formato hexadecimal válido). `StoreShell` llama a `startAnalytics()` (`src/infrastructure/analytics/cloudflare-analytics.ts`): no pide la configuración ni carga el script hasta que `hasConsent('analytics')` es verdadero, y quita el `<script>` si se revoca desde el banner (un beacon que ya se ejecutó en la página actual deja de cargarse en la siguiente navegación completa). El panel no carga analítica.

## Monitorización

- Disponibilidad: `GET /api/health` devuelve `200` o `503` con `version`, `environment`, `checks` (`kv`, `supabase`: `ok`, `error` o `off`) y `features`. Apúntalo desde UptimeRobot, Better Stack o una Health Check de Cloudflare.
- Errores: con `sentry` activado, los errores no controlados del Worker se envían a Sentry por `fetch` (sin SDK, sin datos de usuario ni IP). Sin DSN, van a la consola como JSON.
- Logs: una línea JSON por petición con `requestId`, `route`, `status` y `durationMs`, sin datos personales. La respuesta incluye `x-request-id` para cruzar con el log. Míralos con `bunx cf workers tail`.
