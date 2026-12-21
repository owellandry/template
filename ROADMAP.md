# Roadmap de Casa Lote

Tienda + panel de dropshipping sobre React, TypeScript, Tailwind, Cloudflare Workers y Supabase.
Este documento ordena lo que falta por prioridad, impacto y esfuerzo.

Escala de esfuerzo: **S** ≤ 1 día · **M** 2-5 días · **L** 1-2 semanas · **XL** más.

## Estado actual

- [x] Arquitectura hexagonal micromodular (`domain`, `application/ports`, `infrastructure`, `ui`)
- [x] Alias `@/` y tipos estrictos
- [x] Chunk routes: una página por chunk y backends bajo demanda
- [x] Rediseño visual (paleta en `:root`, Onest + Plus Jakarta Sans)
- [x] Instalación guiada en `/setup` con guard de prioridad máxima
- [x] Bloqueo de `/setup` tras instalar (reinicio solo en dev)
- [x] Tienda: portada, catálogo, ficha, cesta, pago, gracias, seguimiento
- [x] Panel: resumen, pedidos, ficha de pedido, piezas, formulario, proveedores, ajustes, login
- [x] Dos backends: demo en localStorage y Supabase
- [x] Supabase: esquema, RLS, perfiles, RPC `place_order` (precio en servidor), RPC `lookup_order`
- [x] Worker con `/api/health`
- [x] 8 tests de dominio con `node:test`

## Fase 0 · Fundaciones de calidad

- [x] **Lint y formato**: Biome (o ESLint + Prettier) con script `bun run lint` y `bun run format` · S · crítico
- [x] **CI**: GitHub Actions que corra typecheck, tests y build en cada push/PR · S · crítico
- [x] **Tests de dominio ampliados**: reglas de producto/proveedor, máquina de estados de pedido, precios límite · M · alto
- [x] **Tests de adaptadores**: repositorios demo con store en memoria, mapeadores de Supabase, `setup-store` _(repositorios local y remoto de la instalación en `tests/setup.test.ts` y `tests/setup-config-update.test.ts`)_ · M · alto
- [x] **Tests de componentes**: React Testing Library + happy-dom para el flujo de cesta, el formulario de pago, la cuenta de cliente y la accesibilidad de la tienda _(`*.test.tsx`, mismo runner de node:test)_ · M · medio
- [x] **E2E**: Playwright con el flujo `/setup → demo → compra → panel` _(Chromium, `bun run test:e2e`, job `e2e` en CI; instalación, compra, stock, cuenta, panel, legal, teclado y axe; ver README)_ · L · alto
- [x] **Cobertura** y umbral mínimo · S · medio
- [x] **Error boundary** global + pantalla de error amable · S · alto
- [x] **`.editorconfig`, `engines`, `packageManager`** para fijar entorno · S · medio
- [x] **Hooks de git** (lefthook): lint y test antes de commit · S · bajo

## Fase 1 · Instalación de verdad

- [x] **Persistir la instalación en el servidor** (KV en Cloudflare) en vez de solo localStorage. `GET/POST /api/setup`; localStorage queda solo como plan B en desarrollo o sin Worker · L · crítico
- [x] **Bloqueo real de `/setup`**: el Worker responde 409 si ya hay instalación y valida la configuración · M · crítico
- [x] **Token de instalación**: secreto `SETUP_TOKEN`, comparado en tiempo constante, pedido en el primer paso · S · crítico
- [x] **Crear la cuenta admin desde el wizard** (Supabase Auth + RPC `claim_first_admin`, solo mientras no haya admin), con clave elegida por el usuario · M · crítico
- [x] **Probar la conexión** en el paso de datos: URL, clave, tablas existentes y RPC disponibles · M · alto
- [ ] **Ejecutar el esquema desde el wizard** (hoy solo lo detecta y explica que hay que ejecutar `supabase/schema.sql`; ejecutarlo exigiría una clave de servicio o un token de gestión) · L · alto
- [x] **Configurar envío y moneda** en el setup, con una sola fuente: `pricing.ts` lee de la configuración y `place_order` de `shop_settings` · M · alto
- [x] **Configurar métodos de pago** (transferencia sí/no, contra entrega sí/no, IBAN validado con mod-97) · S · alto
- [x] **Semilla opcional** en modo demo: cargar los datos de ejemplo o arrancar la tienda vacía · S · medio
- [x] **Borrador de instalación**: poder salir y retomarla (localStorage, sin token ni claves) · S · medio
- [x] **Migraciones de setup**: campo `version` y `migrateSetup` en el dominio (v1 → v2) · M · alto
- [x] **Reconfigurar / reparar** desde Ajustes (con protección), para no quedarse bloqueado en producción · M · alto — `PUT /api/setup/config` (JWT de admin, o token en demo) y confirmación explícita para cambiar de backend

## Fase 2 · Tienda

- [x] **Variantes de producto** (talla, color) con precio y stock propios · L · alto
- [x] **Varias imágenes por producto** + galería · M · alto
- [x] **Subida de imágenes a Supabase Storage** (puerto `ImageStorage`, bucket `product-images`; en demo, data URL) · M · alto
- [x] **Stock real**: descontar al crear pedido con bloqueo de fila y devolver al cancelar · L · crítico · *sin reservas temporales: el stock se descuenta al crear el pedido*
- [x] **Cupones y descuentos** · M · alto
- [x] **Envío por zona** y opción de recogida · M · alto
- [x] **Pasarela de pago** (Stripe) además de transferencia y contra entrega · L · alto · *un solo contrato cliente/Worker (`docs/contracts/payments.md`), con tests de integración; sin probar contra Stripe real*
- [x] **Emails transaccionales** (confirmación, enviado, entregado) con Resend o Cloudflare Email · L · alto — Resend por fetch y consola en dev; falta un botón de reenvío en el panel
- [x] **Cuenta de cliente**: registro, login, recuperar clave, direcciones e historial de pedidos (opcional; compra como invitado siempre; ver `docs/contracts/accounts.md`) · L · alto
- [x] **Devoluciones y reembolsos** · M · medio · *el reembolso del dinero se hace fuera de la app; aquí se registra y se marca el pedido*
- [x] **Páginas legales**: términos, privacidad, cookies, aviso legal, devoluciones _(plantillas en `/legal/:slug` con los datos de la marca; las debe revisar un profesional)_ · M · crítico
- [x] **Consentimiento de cookies** (si se añade analítica): banner y `hasConsent('analytics')` · S · alto
- [x] **SEO**: metadatos por ruta, Open Graph, `sitemap.xml`, `robots.txt`, JSON-LD de producto _(un solo generador en `src/domain/seo`, servido por el Worker; ver `docs/contracts/sitemap.md`)_ · M · alto
- [x] **Búsqueda y filtros**: mejor búsqueda, orden, rango de precio, paginación · M · medio
- [x] **Relacionados y vistos hace poco** · S · medio
- [x] **Favoritos / lista de deseos** · M · bajo · *en localStorage; enlazado desde la cabecera*
- [x] **Newsletter** _(doble opt-in por el Worker, baja con enlace; en demo se confirma al instante; ver `docs/contracts/newsletter.md`)_ · S · bajo
- [x] **i18n y multi-moneda** _(toda la tienda pasa por `t` y el diccionario `es`; no hay otros idiomas. El panel y los mensajes de error del dominio quedan en español fijo; moneda configurable en /setup y formato por locale)_ (opcional si el negocio es solo España) · L · bajo
- [x] **Accesibilidad**: auditoría axe, navegación por teclado, contraste _(axe en E2E sobre tienda, panel e instalador sin violaciones serias ni críticas, y flujo de compra solo con teclado; ver `docs/a11y.md`. El lector de pantalla no se ha probado)_ · M · alto
- [x] **PWA**: manifest, iconos y service worker mínimo (solo `/assets/*`) · S · bajo

## Fase 3 · Panel

- [x] **Pedidos**: búsqueda, filtros por estado/fecha (en la URL), acciones en lote con confirmación, exportar CSV (`;`, BOM) · M · alto
- [x] **Historial de estados** por pedido (tabla `order_events` con trigger; línea de tiempo en la ficha) · M · alto
- [x] **Cancelar pedido y reembolso** (motivo obligatorio, seguimiento editable) · M · medio — marcar reembolsado no mueve dinero: se devuelve a mano o desde Stripe
- [x] **Albarán / factura** imprimible (datos fiscales, IVA con redondeo por línea, numeración correlativa en servidor) · L · alto — sin Veri*factu (Fase 5)
- [x] **Enviar el pedido al proveedor** desde la app (email por el Worker; reenvío de emails al cliente) · M · alto — sin probar con Resend ni Supabase reales
- [x] **Productos**: duplicar, archivar, edición masiva, subida de imagen · M · medio
- [x] **Proveedores**: histórico por proveedor, plazo real, pedidos asociados · M · medio
- [x] **Clientes**: listado agregado desde pedidos y su historial (`/admin/clientes`) · M · medio
- [x] **Informes**: ventas, margen, top piezas, gráficas por mes · L · alto
- [x] **Gestión de admins y roles** desde el panel (super admin, admin, cliente) · M · medio — el alta de cuentas sigue en Supabase Auth o en el registro de cliente; aquí solo se promueve por correo
- [x] **Editor de tema desde el panel**: header, navbar, footer, colores y tipografía sobre componentes prehechos · L · alto — 3 variantes de cabecera y de pie, 5 pares de fuentes y contraste AA validado
- [x] **Auditoría** de cambios del panel · M · bajo
- [x] **Notificaciones en tiempo real** de pedidos nuevos (Supabase Realtime; evento `storage` en demo) · M · medio — sin probar contra Supabase real
- [x] **Ajustes completos**: marca, IBAN, envío, pagos, datos, backups, reset demo · M · alto
- [x] **Exportar / importar respaldo** de datos · M · medio — con Supabase los pedidos se exportan pero no se importan
- [x] **Command palette** y atajos (opcional) · M · bajo

## Fase 4 · Plataforma Cloudflare

- [x] **API en el Worker**: router modular, setup, pagos (Stripe), emails, imágenes, sitemap y health · L · crítico
- [x] **KV o D1** para la configuración del despliegue (KV) · M · crítico
- [x] **R2** para imágenes de producto · M · alto — API en el Worker; el formulario de producto la usa si está activada y, si no, Supabase Storage
- [x] **Queues / Cron** para emails, recordatorios y limpieza · M · medio
- [x] **Rate limiting**: binding de Cloudflare con caída a memoria (setup, pagos, imágenes, emails) y límite de intentos en `lookup_order` · S · alto
- [x] **Cabeceras de seguridad y CSP** en el Worker y en `public/_headers` · S · alto
- [x] **Dominio propio, staging y producción** con despliegues de vista previa · M · alto — config y workflow manual hechos; sin probar contra una cuenta real
- [x] **Analítica** privada (Cloudflare Web Analytics o Umami) · S · medio — token en `GET /api/public-config`, script solo con consentimiento y se quita al revocar; Umami no implementado
- [x] **Monitorización de errores** (Sentry) y de disponibilidad · S · alto — Worker y /api/health; el navegador aún no reporta
- [x] **Backups de Supabase** y plan de restauración · S · crítico — docs/backups.md y scripts/backup.sh
- [x] **Logs estructurados** en el Worker · S · medio

## Fase 5 · Escala (opcional)

- [ ] Multi-tenant / varias tiendas con el mismo despliegue · XL · bajo — *diseñado, no implementado*: la decisión es una tienda por despliegue (`docs/multi-tenant.md`)
- [x] Portal de proveedor para actualizar stock y precios · XL · bajo — `/proveedor`, rol `supplier`, RPC `supplier_update_stock`; el proveedor cambia stock, coste y plazo, **no precios de venta**; sin probar contra Supabase real (`docs/proveedores.md`)
- [x] Sincronización de stock con proveedores · L · bajo — feed CSV con cron del Worker y subida manual con vista previa; sin probar contra Supabase ni feeds reales
- [ ] Facturación electrónica (Veri*factu en España) · L · medio — *parcial*: registro con huella encadenada, tabla inmutable y QR de cotejo; sin envío a la AEAT, sin homologar y con campos por verificar (`docs/verifactu.md`)
- [x] Recomendador / búsqueda semántica · L · bajo — «se compran juntos», búsqueda tolerante a erratas y `/api/search` con Workers AI opcional (sin enlazar en la interfaz; sin probar contra Workers AI real)
- [x] App móvil del panel · XL · bajo — como PWA instalable con avisos del navegador (`docs/panel-movil.md`); la app nativa y Web Push quedan fuera
## Top 20 por prioridad

| # | Tarea | Fase | Esfuerzo |
|---|-------|------|----------|
| 1 | ~~Instalación persistida en servidor (KV/D1)~~ | 1 | L |
| 2 | ~~Bloqueo real de `/setup` + token de instalación~~ | 1 | M |
| 3 | ~~Crear admin desde el wizard~~ | 1 | M |
| 4 | Stock real al crear pedido | 2 | L |
| 5 | Lint + CI | 0 | S |
| 6 | Backups de Supabase | 4 | S |
| 7 | Error boundary global | 0 | S |
| 8 | Páginas legales | 2 | M |
| 9 | Emails transaccionales | 2 | L |
| 10 | Pasarela de pago | 2 | L |
| 11 | ~~Probar conexión en setup~~ | 1 | M |
| 12 | ~~Envío/moneda configurables y fuente única~~ | 1 | M |
| 13 | Tests de adaptadores y E2E | 0 | L |
| 14 | ~~CSP y cabeceras de seguridad~~ | 4 | S |
| 15 | Reconfigurar/reparar desde Ajustes | 1 | M |
| 16 | Pedidos: filtros, historial y export | 3 | M |
| 17 | Albarán/factura imprimible | 3 | L |
| 18 | SEO por ruta + sitemap | 2 | M |
| 19 | Cuenta de cliente | 2 | L |
| 20 | Informes del panel | 3 | L |

## Deuda técnica detectada

- ~~`supabase/schema.sql` comenta `src/lib/pricing.ts`, ruta antigua tras el refactor.~~
- ~~Los precios de envío están duplicados en `pricing.ts` y en la función SQL.~~
- ~~`lookup_order` no tiene rate limiting.~~ Ahora limita los fallos por IP y por número de pedido; la IP sale de una cabecera falseable, así que falta un límite global en el borde.
- ~~El `setup` vive en localStorage: limpiar el navegador "desinstala" la tienda.~~
- ~~El worker no tiene cabeceras de seguridad ni CSP.~~
- ~~La cuenta admin solo se crea a mano en Supabase.~~
- Quien ya tenía una instalación en localStorage (v1) y despliega con Worker tiene que reinstalar: la del navegador no se sube al servidor.
- El rate limit del Worker es en memoria (por isolate), no global: usar el binding de rate limit de Cloudflare si hace falta.
- `claim_first_admin` deja una ventana entre ejecutar el esquema e instalar: hasta que hay un admin, cualquier usuario registrado puede reclamarlo.
- KV no tiene escritura condicional: dos instalaciones simultáneas podrían pisarse (el token lo hace improbable).
- ~~Los ajustes de envío, moneda y pago no se pueden editar tras instalar.~~ Ya se editan en Ajustes.

## Decisiones pendientes

- ¿El despliegue será una sola tienda por instalación o multi-tenant?
- ¿La instalación podrá hacerse sin Supabase (solo Cloudflare D1)?
- ¿Pago con tarjeta desde el inicio o solo transferencia/contra entrega?
- ¿Habrá cuentas de cliente o solo compra como invitado?
- ¿Idiomas: solo español o i18n desde el principio?
