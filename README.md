# Casa Lote

Generador de tiendas: una web preconfigurada, lista para un cliente, que se ajusta paso a paso y queda publicada al terminar.

Pensada para dropshipping y ecommerce: quien vende recibe la web ya montada y la gestiona desde un panel, sin tocar código.

Es la idea de WordPress o Wix, pero ligera: no instalas un CMS entero. Abres `/setup`, completas unos pasos y tienes una tienda completa (escaparate, cesta, pago manual, seguimiento y panel de administración) funcionando en Cloudflare, con Supabase o en modo demo.

Hecha con React, TypeScript, Tailwind, Supabase y Cloudflare Workers.

## Cómo funciona

1. Al desplegar, la app arranca vacía: sin configuración no hay tienda.
2. Cualquier ruta manda a `/setup`, que tiene prioridad sobre todo lo demás.
3. El asistente pide lo necesario paso a paso: token de instalación, marca, envío y moneda, métodos de pago (con IBAN validado), dónde viven los datos (con prueba de conexión a Supabase), la cuenta de administrador y un resumen antes de instalar. Si sales a medias, el borrador se guarda en el navegador y lo retomas.
4. La instalación se guarda en el servidor (KV del Worker), no en el navegador. Al terminar, el sitio queda disponible y `/setup` se bloquea: el Worker responde 409 a cualquier otro intento de instalar.
5. En desarrollo (`bun run dev`) se puede reiniciar la instalación desde el propio `/setup`. En producción no hay reinicio.

La **pasarela de pago todavía no se toca**: el cobro es manual (transferencia o contra entrega) hasta que se decida el proveedor. El resto de la configuración sí se puede ajustar en la instalación.

## Roles

La app se reparte en tres perfiles:

- **Super admin (`super_admin`)**: hace la instalación en `/setup`, conecta los datos y gestiona el equipo (`/admin/equipo`): es el único que cambia roles.
- **Admin (`admin`)**: gestiona la tienda desde el panel: catálogo, proveedores, pedidos, ajustes y la personalización del sitio.
- **Cliente (comprador)**: usa la tienda pública, compra y sigue su pedido.
- **Proveedor (`supplier`)**: cuenta opcional de un taller, vinculada por un admin a un solo proveedor; solo entra en `/proveedor` (ver Escala).

El super admin deja todo instalado, el admin lo ajusta y vende, y el cliente solo ve la web. La apariencia (colores, tipografía, bordes, cabecera, pie y anuncio) se edita en Ajustes → Apariencia. El primer admin que reclama el proyecto (`claim_first_admin`) es `super_admin`; en instalaciones anteriores el admin más antiguo se promueve al volver a ejecutar el esquema.

**Alta de usuarios.** Las cuentas se crean en Supabase Auth (Authentication → Users) o con el registro de cliente de la tienda. En `/admin/equipo` un super admin solo *promueve* por correo a una cuenta que ya existe (RPC `set_user_role_by_email`) o cambia el rol de un perfil (`set_user_role`); siempre queda al menos un super admin. En la demo la lista de equipo es simulada.

## Probarla

```bash
bun install
bun run dev
```

Abre la dirección que imprime Vite: te llevará a `/setup`. Elige el modo **demo** para probar sin configurar nada. Entras al panel con cualquier correo y la clave `lote`; los datos se quedan en este navegador.

Para probar con datos reales, elige **Supabase** en el paso de datos y sigue la sección siguiente.

```bash
bun run test       # dominio, Worker, adaptadores y componentes (*.test.ts y *.test.tsx)
bun run typecheck  # TypeScript en modo estricto
bun run build      # build de producción
```

### Pruebas E2E (Playwright)

Las pruebas de extremo a extremo (`e2e/`) abren Chromium contra `bun run dev` (Vite + Worker local con KV simulado) y recorren la instalación en modo demo, la compra como invitado, el stock, la cuenta de cliente, el panel, las páginas legales, el teclado y una auditoría de accesibilidad con axe. No entran en `bun run test` ni en lefthook.

```bash
bunx playwright install chromium   # una vez (en Linux/CI: --with-deps)
bun run test:e2e                   # todo; arranca el servidor solo, en el puerto 5188
bun run test:e2e -- e2e/compra.spec.ts   # un archivo
bun run test:e2e:ui                # modo interactivo
```

Cada ejecución reinicia la instalación del Worker local (`POST /api/setup/reset`, solo existe en desarrollo) y usa un `.dev.vars` de prueba con `SETUP_TOKEN=e2e-token`: si ya tenías uno, se guarda en `.dev.vars.e2e-backup` y se restaura al terminar. Tras un fallo, el informe queda en `playwright-report/` (`bunx playwright show-report`) y las trazas en `test-results/`. El puerto 5188 debe estar libre.

## Conectar Supabase

El asistente pide la URL del proyecto y la clave **anon**. Antes de instalarlo:

1. Crea un proyecto en [supabase.com](https://supabase.com).
2. En el SQL Editor, ejecuta `supabase/schema.sql`.
3. Para la primera instalación, desactiva Confirm email en Authentication → Providers → Email (si no, la cuenta de administrador no puede entrar al instante).
4. En `/setup`, pega la URL y la clave anon y pulsa **Probar conexión**: comprueba la clave, las tablas y las funciones `place_order`, `lookup_order` y `claim_first_admin`. Si falta algo, te dice que ejecutes `supabase/schema.sql`. No pongas la `service_role` en la web (el asistente la rechaza).
5. En el paso de administrador, elige correo y clave. Al instalar, el asistente crea la cuenta y la hace admin con la función `claim_first_admin`, que **solo funciona mientras no exista ningún admin**. Ejecuta el esquema e instala seguidos: hasta que haya un admin, cualquier usuario registrado podría reclamarlo.

El precio lo calcula la base de datos al crear el pedido: el navegador no puede inventárselo. El envío, la moneda y los métodos de pago activos salen de la tabla `shop_settings` (una sola fila), que el asistente rellena con la sesión del admin.

### Administrador a mano

Si prefieres no crearlo desde el asistente (casilla «Prefiero crear el administrador a mano»), hazlo en Authentication → Users y luego:

```sql
update public.profiles
set role = 'super_admin'
where id = (select id from auth.users where email = 'tu@correo.com');

insert into public.shop_settings (id, currency, shipping_cents, free_shipping_from_cents, transfer_enabled, cod_enabled)
values (true, 'EUR', 490, 5000, true, true)
on conflict (id) do update set
  currency = excluded.currency,
  shipping_cents = excluded.shipping_cents,
  free_shipping_from_cents = excluded.free_shipping_from_cents,
  transfer_enabled = excluded.transfer_enabled,
  cod_enabled = excluded.cod_enabled,
  updated_at = now();
```

Escribir en `shop_settings` exige ser admin (RLS), por eso el asistente lo hace con la sesión de la cuenta que acaba de crear. Pon en el SQL los mismos valores que en el asistente: la web usa los de la instalación y la base de datos los de esta tabla.

`lookup_order` (seguimiento de pedido) frena la fuerza bruta: tras 8 búsquedas fallidas en 10 minutos desde la misma IP, o sobre el mismo número de pedido, devuelve un error. La IP viene de `X-Forwarded-For`, que quien llama puede falsear; el límite por número de pedido es el que protege de verdad. Para un límite global, añade además un rate limit en el borde.

También se puede seguir configurando por variables de entorno (`.env.example` → `.env`) si no usas el asistente.

## Publicar en Cloudflare

La guía de Workers para React + Vite está en la documentación de Cloudflare. Este repo ya trae `cloudflare.config.ts` y el plugin de Vite. El Worker (`worker/`) guarda la instalación en **KV** y la protege con un **token de instalación**.

### KV y token de instalación

`cloudflare.config.ts` declara dos bindings:

- `SETUP_KV`: el namespace de KV donde vive la instalación.
- `SETUP_TOKEN`: un secreto. El primer paso del asistente lo pide, y el Worker lo compara en tiempo constante. Sin él, nadie puede reclamar un despliegue vacío. Si el secreto no existe en producción, el Worker se niega a instalar.

```bash
bunx cf auth login

# 1. KV: si el despliegue no lo crea solo, créalo y pon su id en cloudflare.config.ts
#    (SETUP_KV: bindings.kv({ id: "..." })).
bunx cf kv namespaces create --help

# 2. Secreto: genera un valor largo y guárdalo en el Worker (te lo pide por stdin o prompt).
openssl rand -hex 32
bunx cf workers secrets update SETUP_TOKEN

# 3. Despliega, abre /setup y escribe ese token en el primer paso.
bun run deploy
```

En desarrollo, `bun run dev` usa un KV local simulado. Copia `.dev.vars.example` a `.dev.vars` para poner un `SETUP_TOKEN` local; si no lo pones, en desarrollo el asistente no pide token. Sin Worker (por ejemplo `vite` sobre un hosting estático) el asistente cae a localStorage, solo para probar.

### API del Worker

- `GET /api/setup`: estado público (instalada o no, si exige token). Si está instalada, devuelve la configuración pública, sin secretos.
- `POST /api/setup/verify`: comprueba el token sin instalar.
- `POST /api/setup`: instala. Valida todo en el servidor y responde **409** si ya hay instalación, **401** con un token incorrecto y **429** tras demasiados intentos.
- `POST /api/setup/reset`: solo con `bun run dev` (`DEV_MODE`); en producción responde 403.
- `PUT /api/setup/config`: edita la configuración ya instalada (marca, envío, moneda, pagos) desde Ajustes. Con Supabase exige `Authorization: Bearer <JWT de un admin>` (se valida contra Supabase Auth y `profiles`); en modo demo, donde no hay cuentas, pide el `SETUP_TOKEN` en el cuerpo (`token`). Cambiar el backend (modo, URL o clave) solo se acepta con `confirmBackendChange: true`; si no, responde **409** (`backend_change_requires_confirmation`).
- `GET /api/health`.

Las respuestas de la API llevan cabeceras de seguridad y CSP, y `public/_headers` aplica la CSP de la web (permite `https://*.supabase.co`, `wss://*.supabase.co` y las fuentes de Google). Si usas un dominio propio de Supabase, añádelo a `connect-src` en `worker/security.ts` y en `public/_headers`. El límite de intentos del Worker es en memoria, por IP y por isolate: frena la fuerza bruta casual; para un límite global, usa el binding de rate limit de Cloudflare.

Si configuras Supabase por variables de entorno, `bun run build` mete `VITE_SUPABASE_URL` y `VITE_SUPABASE_ANON_KEY` dentro del JavaScript y tienen que existir antes de construir. Si usas `/setup`, no hacen falta: la conexión se elige al instalar.

La tienda es la página estática y, al recargar una ruta, Cloudflare devuelve `index.html`.

### Plataforma Cloudflare: pagos, emails, imágenes, cron y monitorización

El Worker organiza la API en módulos con un router pequeño (`worker/router.ts`): respuestas JSON uniformes (`{ error, code? }`), `x-request-id` en cada respuesta y un log JSON por petición (ruta, estado, duración; sin datos personales). Todas las funciones externas van detrás de un puerto y quedan **desactivadas** si falta su clave.

| Ruta | Para qué | Se activa con |
|---|---|---|
| `GET /api/health` | versión, entorno, comprobaciones de KV y Supabase (503 si algo configurado falla) | siempre |
| `GET /sitemap.xml` | rutas estáticas y productos activos (clave anon) | siempre |
| `POST /api/newsletter/subscribe`, `GET /api/newsletter/confirm\|unsubscribe` | doble opt-in de la newsletter (correo de confirmación con Resend o consola), ver `docs/contracts/newsletter.md` | `SUPABASE_SERVICE_ROLE_KEY` |
| `GET /api/public-config` | token público de analítica | `CF_ANALYTICS_TOKEN` (opcional) |
| `GET /api/payments/config`, `POST /api/payments/checkout-session`, `POST /api/payments/webhook` | Stripe Checkout por REST, firma HMAC, y RPC `mark_order_paid` / `release_unpaid_order` | `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `SUPABASE_SERVICE_ROLE_KEY` |
| `POST /api/emails/order-event` | emails de pedido (Resend o consola), con cola opcional | `EMAIL_WEBHOOK_SECRET`, `SUPABASE_SERVICE_ROLE_KEY` (+ `RESEND_API_KEY`, `MAIL_FROM`) |
| `POST /api/emails/supplier-order` | manda el pedido al taller por email (solo admin, JWT de Supabase) | `SUPABASE_SERVICE_ROLE_KEY` (+ `RESEND_API_KEY`, `MAIL_FROM`) |
| `POST /api/admin/emails/order-event` | reenvía al cliente el email de un evento (solo admin; no expone el secreto del webhook) | `SUPABASE_SERVICE_ROLE_KEY` (+ `RESEND_API_KEY`, `MAIL_FROM`) |
| `POST /api/images`, `GET /images/*` | imágenes de producto en R2 (solo el admin sube) | binding `IMAGES` |

- Cron diario: limpieza (`cleanup_expired()`) y recordatorio de pago (`docs/contracts/cron.md`).
- **Database Webhook de Supabase** para los emails: en Database → Webhooks, tabla `orders`, eventos Insert y Update, `POST https://TU-DOMINIO/api/emails/order-event` con la cabecera `Authorization: Bearer <EMAIL_WEBHOOK_SECRET>`. Pasos completos en `docs/contracts/emails.md`.
- Rate limit: bindings de Cloudflare (`RL_*`) con caída al limitador en memoria.
- Analítica (Cloudflare Web Analytics, solo con consentimiento) y Sentry: `CF_ANALYTICS_TOKEN` y `SENTRY_DSN`. El token lo publica `GET /api/public-config` y la tienda carga el script solo con consentimiento (`startAnalytics`). La CSP ya permite Stripe y la analítica.
- La service role y el resto de secretos viven solo en el Worker: `bunx cf workers secrets update NOMBRE`. En local, `.dev.vars` (mira `.dev.vars.example`).
- Entornos, dominio, previews, el workflow manual de despliegue y R2 frente a Supabase Storage: `docs/deploy.md`. Copias de seguridad y restauración: `docs/backups.md` y `scripts/backup.sh`. Contratos: `docs/contracts/`.
- `public/_headers` se regenera desde `worker/security.ts` con `node --import tsx scripts/sync-headers.mjs`.

## Qué incluye la tienda

- Escaparate: portada, catálogo con búsqueda (sin tildes ni mayúsculas), orden, rango de precio y paginación guardados en la URL, ficha de cada pieza con galería y variantes, relacionados, vistos hace poco, favoritos (`/favoritos`, en localStorage), cesta y pago.
- Stock real: cada pedido descuenta unidades (con bloqueo de fila en `place_order`), no se vende más de lo que hay y cancelar devuelve el stock.
- Variantes (talla, color) con precio y stock propios; varias fotos por pieza, con subida a Supabase Storage (bucket `product-images`) o, en demo, como data URL (máximo 200 KB).
- Cupones (porcentaje o importe fijo, compra mínima, caducidad, usos máximos) desde el panel (`/admin/cupones`).
- Envío por zona (península, Baleares, Canarias, Ceuta y Melilla, y países concretos) y recogida en tienda, configurables en Ajustes del panel.
- Devoluciones: el cliente las pide desde el seguimiento (con motivo) y el admin las acepta o rechaza en el pedido.
- Seguimiento de pedido por número y correo.
- Panel: cola de pedidos, ficha de cada pieza con coste, margen, stock, variantes y fotos, cupones, proveedores, ajustes e instalación.
- Un texto por taller, listo para copiar, con la dirección del cliente y el SKU.
- Cobro: transferencia o contra entrega, y tarjeta con Stripe (opcional, desactivada por defecto).

### Pago con tarjeta (Stripe)

Es opcional y viene apagado. Para encenderlo hacen falta tres cosas: ejecutar el `supabase/schema.sql` actualizado, que el Worker tenga las claves de Stripe y marcar «Ofrecer pago con tarjeta» en Ajustes. Sin las claves del Worker la opción no aparece en la tienda. La tienda crea el pedido y llama al Worker (`POST /api/payments/checkout-session`); el webhook de Stripe marca el pedido como pagado. El contrato exacto (petición, respuesta, eventos y cómo marcar el pedido) está en `docs/contracts/payments.md`.

### Cambios de esquema de la Fase 2

Si ya tenías Supabase instalado, vuelve a ejecutar `supabase/schema.sql` (es idempotente): añade stock, variantes, fotos, cupones, devoluciones, envío por zona, el bucket de fotos y sustituye `place_order`. En modo demo, los datos del navegador se migran solos (base v1 → v2) sin perder pedidos.

El IBAN, el titular, los métodos de pago activos (transferencia y/o contra entrega, al menos uno), la moneda y el envío se eligen en `/setup`. El IBAN se valida con el checksum mod-97.

Por defecto el envío son 4,90 € y es gratis desde 50 €. Son la única fuente: `src/domain/pricing/pricing.ts` lee de la configuración instalada y, con Supabase, `place_order` lee de `shop_settings`; el asistente escribe los mismos valores en los dos sitios.

### Panel: gestión y personalización (Fase 3)

Si ya tenías Supabase, vuelve a ejecutar `supabase/schema.sql` (idempotente): añade `products.archived`, `shop_settings.theme`, el rol `super_admin`, las RPC `set_user_role`, `set_user_role_by_email` y `list_team`, y la tabla `audit_log` con sus triggers.

- **Piezas** (`/admin/productos`): duplicar (la copia nace oculta), archivar/desarchivar (el listado enseña las activas por defecto; archivada no es lo mismo que oculta) y edición masiva (precio en %, categoría, visibilidad, proveedor). La subida de fotos usa R2 (`POST /api/images`) si el Worker lo tiene activado y, si no, Supabase Storage.
- **Informes** (`/admin/informes`): ventas, pedidos, ticket medio y margen por mes, top piezas por unidades y margen, y ventas por proveedor, con filtro de fechas. Las gráficas son SVG propio y cada una lleva su tabla. Cuentan los pedidos vivos (sin cancelados ni reembolsados).
- **Equipo** (`/admin/equipo`) y **auditoría** (`/admin/auditoria`): ver arriba los roles. La auditoría la rellenan triggers en `products`, `suppliers`, `coupons`, `shop_settings` y en el rol de `profiles`; en la demo la escribe la app en `localStorage` (últimos 500 cambios).
- **Ajustes** (`/admin/ajustes?seccion=…`): marca y datos fiscales, envío (moneda, tarifa base y por zona), pagos (IBAN validado, contra entrega, tarjeta), datos (probar conexión y cambiar de backend con doble confirmación), apariencia y respaldo. Con Supabase la moneda, el envío base y los pagos también se copian a `shop_settings` para que `place_order` los use.
- **Apariencia**: el tema (`theme`, versionado) se guarda en `shop_settings` y se aplica al arrancar como variables CSS; las fuentes son pares de Google Fonts ya permitidos por la CSP. La vista previa es en vivo y no deja guardar colores que no lleguen a contraste AA (4,5:1).
- **Respaldo**: exporta un JSON versionado (piezas, variantes, proveedores, cupones, ajustes y pedidos). Al importar se valida y se muestra una vista previa: en demo sustituye todo; con Supabase solo hace upsert de piezas, proveedores, cupones y ajustes (los pedidos no se importan).
- **Paleta de comandos**: `Ctrl/Cmd + K` en el panel para ir a una página o buscar piezas y pedidos; `?` muestra los atajos.

### Contenido, legal y presencia

- **Páginas legales** (`/legal/terminos`, `privacidad`, `cookies`, `aviso-legal`, `devoluciones`): plantillas en español para una tienda en España (LSSI, RGPD, desistimiento de 14 días), con el nombre y el correo de la marca. Los datos fiscales opcionales (razón social, NIF/CIF y dirección) se piden en el paso «Marca» de `/setup`. **Son plantillas: que las revise un profesional antes de publicar.**
- **Cookies**: banner con aceptar, rechazar y configurar. La elección se guarda en `localStorage` con versión (`casa-lote-consent`). Cualquier código no esencial (analítica) debe preguntar antes con `hasConsent("analytics")` de `src/application/consent/consent-store.ts`.
- **SEO**: `useSeo` pone título, descripción, canonical, Open Graph, Twitter y JSON-LD por ruta; la ficha de producto añade el JSON-LD de producto y el layout el de organización. `public/robots.txt` bloquea `/admin` y `/setup`. El `sitemap.xml` lo genera `buildSitemap` (`src/domain/seo/sitemap.ts`); el Worker lo sirve en `/sitemap.xml` (y `/robots.txt` con el `Sitemap:` absoluto), ver `docs/contracts/sitemap.md`.
- **Newsletter**: formulario en el pie con casilla de consentimiento explícito. En demo se guarda en el navegador; con Supabase, en `newsletter_subscribers` (alta anónima, lectura solo admin). El doble opt-in queda pendiente porque necesita enviar emails.
- **i18n**: diccionario `es` y función `t` en `src/ui/i18n/`; el selector de idioma solo aparece si hay más de un idioma registrado. Hoy solo el layout de la tienda y las páginas nuevas usan `t`.
- **PWA**: `manifest.webmanifest` e iconos (`node scripts/generate-icons.mjs` los regenera). El service worker (`public/sw.js`, solo en producción) únicamente cachea `/assets/*`; no toca `/api`, `/admin`, `/setup` ni las páginas.
- **Accesibilidad**: ver `docs/a11y.md`.

### Escala (Fase 5)

Vuelve a ejecutar `supabase/schema.sql` (idempotente). Añade el rol `supplier` y `profiles.supplier_id`, las RPC `link_supplier_account`, `unlink_supplier_account`, `list_supplier_accounts`, `supplier_portal_*`, `supplier_update_stock`, `apply_stock_changes` y `bought_together`, las tablas `supplier_feeds` e `invoice_records`, y sustituye `issue_invoice` por una versión que sella el registro de facturación.

- **Portal de proveedor** (`/proveedor`): un proveedor actualiza stock, coste y plazo de sus piezas y ve los pedidos que le tocan, sin precios de venta ni datos de otros talleres. El admin vincula una cuenta desde Proveedores. En demo: `proveedor@casalote.example` y la clave `lote`. Detalle y políticas en `docs/proveedores.md`.
- **Sincronización de stock**: feed CSV `sku;stock;coste` por proveedor (cron del Worker a las 04:30 UTC, con `CASA_LOTE_FEATURES=stock` y la service role) o subida a mano con vista previa. Registro en `audit_log`.
- **Registro de facturación** (parcial): huella SHA-256 encadenada por factura y QR de cotejo en la factura imprimible. **No es Veri\*factu homologado ni se envía a la AEAT**: lee `docs/verifactu.md`.
- **Recomendaciones y búsqueda**: «Se compran juntos» en la ficha, búsqueda tolerante a erratas en el catálogo y `GET /api/search` (Workers AI, con `CASA_LOTE_FEATURES=ai`; desactivado sin binding). Ver `docs/search.md`.
- **Panel como PWA**: instalable con su propio manifest (`/admin`) y avisos del navegador de pedidos nuevos. Ver `docs/panel-movil.md`; la app nativa queda fuera.
- **Multi-tenant**: no implementado (una tienda por despliegue); el diseño está en `docs/multi-tenant.md`.

## Estructura

Arquitectura hexagonal con módulos pequeños, divididos por concepto:

- `src/domain/` — el núcleo: tipos y reglas puras (producto y stock, proveedor, pedido y devoluciones, cesta, cupones, envío por zona, búsqueda, pago, precios, instalación). No importa React ni infraestructura.
- `src/application/` — puertos (interfaces de repositorios y autenticación) y el estado de la tienda (`ShopProvider`).
- `src/infrastructure/` — adaptadores de salida: demo en localStorage, Supabase, persistencia de la cesta y de la instalación.
- `src/ui/` — adaptadores de entrada: páginas (incluido el asistente de `/setup`), layouts, componentes y estilos.
- `src/app/` — arranque y rutas públicas/privadas con carga por chunk.
- `worker/` — el Worker de Cloudflare: API de instalación sobre KV, límite de intentos y cabeceras de seguridad. Son funciones puras que se prueban con un KV falso.
- `e2e/` — pruebas de extremo a extremo con Playwright (ver «Pruebas E2E»).
- `tests/` — todas las pruebas. Los `*.test.tsx` son de componentes (React Testing Library sobre happy-dom: `tests/helpers/dom.ts` registra el DOM y `tests/helpers/shop-harness.tsx` monta un `ShopContext` real sobre el almacén demo).
- `docs/contracts/` — contratos entre la tienda y el Worker (pagos).

El plan de lo que falta está en `ROADMAP.md`.

### Panel de pedidos

- **Lista de pedidos**: búsqueda por número, nombre o correo, filtros por estado y fechas (quedan en la URL, se pueden compartir), acciones en lote con confirmación y exportación a CSV (`;`, UTF-8 con BOM, abre bien en Excel).
- **Ficha del pedido**: historial de estados (tabla `order_events`, con trigger en `orders`), seguimiento editable (`tracking_*`, lo usa el email de envío), cancelar y reembolsar con motivo obligatorio, envío del pedido al taller por email y reenvío de emails al cliente.
- **Albarán y factura** (`/admin/pedidos/:id/albaran` y `/factura`): imprimibles. La factura usa los datos fiscales de la marca, desglosa el IVA (precios con IVA incluido, 21 % por defecto, se elige al emitir) con redondeo por línea y se numera por serie `F<año>` sin huecos con la función SQL `issue_invoice` (en demo, un contador). No incluye facturación electrónica (Veri*factu).
- **Clientes** (`/admin/clientes`) se agrupan por correo desde los pedidos; **Proveedores** muestra pedidos, importes y plazo real medio (del envío al taller a «en tránsito»).
- **Avisos de pedidos nuevos**: con Supabase llegan por Realtime (la migración añade `orders` a la publicación `supabase_realtime`); en demo, entre pestañas con el evento `storage`. El sonido es opcional y está desactivado por defecto.
- Vuelve a ejecutar `supabase/schema.sql` (idempotente) para añadir `order_events`, `invoices`, `change_order_status`, `issue_invoice` y las columnas de seguimiento. Los datos demo del navegador se migran solos.
