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

- [ ] **Lint y formato**: Biome (o ESLint + Prettier) con script `bun run lint` y `bun run format` · S · crítico
- [ ] **CI**: GitHub Actions que corra typecheck, tests y build en cada push/PR · S · crítico
- [ ] **Tests de dominio ampliados**: reglas de producto/proveedor, máquina de estados de pedido, precios límite · M · alto
- [ ] **Tests de adaptadores**: repositorios demo con store en memoria, mapeadores de Supabase, `setup-store` · M · alto
- [ ] **Tests de componentes**: React Testing Library para flujo de cesta y formularios · M · medio
- [ ] **E2E**: Playwright con el flujo `/setup → demo → compra → panel` · L · alto
- [ ] **Cobertura** y umbral mínimo · S · medio
- [ ] **Error boundary** global + pantalla de error amable · S · alto
- [ ] **`.editorconfig`, `engines`, `packageManager`** para fijar entorno · S · medio
- [ ] **Hooks de git** (lefthook): lint y test antes de commit · S · bajo

## Fase 1 · Instalación de verdad

- [ ] **Persistir la instalación en el servidor** (KV o D1 en Cloudflare) en vez de solo localStorage. Hoy la instalación vive por navegador, no por despliegue · L · crítico
- [ ] **Bloqueo real de `/setup`**: validar en el Worker, no solo en el cliente · M · crítico
- [ ] **Token de instalación**: que cualquiera no pueda reclamar un despliegue vacío · S · crítico
- [ ] **Crear la cuenta admin desde el wizard** (Supabase Auth + `profiles.role = 'admin'`), con clave elegida por el usuario · M · crítico
- [ ] **Probar la conexión** en el paso de datos: URL, clave, tablas existentes y RPC disponibles · M · alto
- [ ] **Ejecutar el esquema desde el wizard** (o detectar que falta y enlazar a `supabase/schema.sql`) · L · alto
- [ ] **Configurar envío y moneda** en el setup y dejar de duplicar constantes entre `pricing.ts` y `schema.sql` · M · alto
- [ ] **Configurar métodos de pago** (transferencia sí/no, contra entrega sí/no, IBAN validado) · S · alto
- [ ] **Semilla opcional**: cargar los datos de ejemplo o arrancar la tienda vacía · S · medio
- [ ] **Borrador de instalación**: poder salir y retomarla · S · medio
- [ ] **Migraciones de setup**: versionar la configuración y actualizarla al subir de versión · M · alto
- [ ] **Reconfigurar / reparar** desde Ajustes (con protección), para no quedarse bloqueado en producción · M · alto

## Fase 2 · Tienda

- [ ] **Variantes de producto** (talla, color) con precio y stock propios · L · alto
- [ ] **Varias imágenes por producto** + galería · M · alto
- [ ] **Subida de imágenes a Supabase Storage** (hoy es solo una URL) · M · alto
- [ ] **Stock real**: descontar al crear pedido, reservas y bloqueo de sobreventa · L · crítico
- [ ] **Cupones y descuentos** · M · alto
- [ ] **Envío por zona** y opción de recogida · M · alto
- [ ] **Pasarela de pago** (Stripe) además de transferencia y contra entrega · L · alto · *en espera de decisión*
- [ ] **Emails transaccionales** (confirmación, enviado, entregado) con Resend o Cloudflare Email · L · alto
- [ ] **Cuenta de cliente**: registro, login e historial de pedidos · L · alto
- [ ] **Devoluciones y reembolsos** · M · medio
- [ ] **Páginas legales**: términos, privacidad, cookies, aviso legal, devoluciones · M · crítico
- [ ] **Consentimiento de cookies** (si se añade analítica) · S · alto
- [ ] **SEO**: metadatos por ruta, Open Graph, `sitemap.xml`, `robots.txt`, JSON-LD de producto · M · alto
- [ ] **Búsqueda y filtros**: mejor búsqueda, orden, rango de precio, paginación · M · medio
- [ ] **Relacionados y vistos hace poco** · S · medio
- [ ] **Favoritos / lista de deseos** · M · bajo
- [ ] **Newsletter** · S · bajo
- [ ] **i18n y multi-moneda** (opcional si el negocio es solo España) · L · bajo
- [ ] **Accesibilidad**: auditoría axe, navegación por teclado, contraste · M · alto
- [ ] **PWA**: manifest e instalación en móvil (opcional) · S · bajo

## Fase 3 · Panel

- [ ] **Pedidos**: búsqueda, filtros por estado/fecha, acciones en lote, exportar CSV · M · alto
- [ ] **Historial de estados** por pedido (tabla `order_events`) · M · alto
- [ ] **Cancelar pedido y reembolso** · M · medio
- [ ] **Albarán / factura** imprimible (con datos fiscales e IVA) · L · alto
- [ ] **Enviar el pedido al proveedor** desde la app (email o PDF), no copiar a mano · M · alto
- [ ] **Productos**: duplicar, archivar, edición masiva, subida de imagen · M · medio
- [ ] **Proveedores**: histórico por proveedor, plazo real, pedidos asociados · M · medio
- [ ] **Clientes**: listado agregado desde pedidos y su historial · M · medio
- [ ] **Informes**: ventas, margen, top piezas, gráficas por mes · L · alto
- [ ] **Gestión de admins y roles** desde el panel (super admin, admin, cliente) · M · medio
- [ ] **Editor de tema desde el panel**: header, navbar, footer, colores y tipografía sobre componentes prehechos · L · alto
- [ ] **Auditoría** de cambios del panel · M · bajo
- [ ] **Notificaciones en tiempo real** de pedidos nuevos (Supabase Realtime) · M · medio
- [ ] **Ajustes completos**: marca, IBAN, envío, pagos, datos, backups, reset demo · M · alto
- [ ] **Exportar / importar respaldo** de datos · M · medio
- [ ] **Command palette** y atajos (opcional) · M · bajo

## Fase 4 · Plataforma Cloudflare

- [ ] **API en el Worker**: setup, secretos, webhooks de pago, envío de emails · L · crítico
- [ ] **KV o D1** para la configuración del despliegue · M · crítico
- [ ] **R2** para imágenes de producto · M · alto
- [ ] **Queues / Cron** para emails, recordatorios y limpieza · M · medio
- [ ] **Rate limiting** (sobre todo en `lookup_order`) · S · alto
- [ ] **Cabeceras de seguridad y CSP** en el Worker · S · alto
- [ ] **Dominio propio, staging y producción** con despliegues de vista previa · M · alto
- [ ] **Analítica** privada (Cloudflare Web Analytics o Umami) · S · medio
- [ ] **Monitorización de errores** (Sentry) y de disponibilidad · S · alto
- [ ] **Backups de Supabase** y plan de restauración · S · crítico
- [ ] **Logs estructurados** en el Worker · S · medio

## Fase 5 · Escala (opcional)

- [ ] Multi-tenant / varias tiendas con el mismo despliegue · XL · bajo
- [ ] Portal de proveedor para actualizar stock y precios · XL · bajo
- [ ] Sincronización de stock con proveedores · L · bajo
- [ ] Facturación electrónica (Veri*factu en España) · L · medio
- [ ] Recomendador / búsqueda semántica · L · bajo
- [ ] App móvil del panel · XL · bajo

## Top 20 por prioridad

| # | Tarea | Fase | Esfuerzo |
|---|-------|------|----------|
| 1 | Instalación persistida en servidor (KV/D1) | 1 | L |
| 2 | Bloqueo real de `/setup` + token de instalación | 1 | M |
| 3 | Crear admin desde el wizard | 1 | M |
| 4 | Stock real al crear pedido | 2 | L |
| 5 | Lint + CI | 0 | S |
| 6 | Backups de Supabase | 4 | S |
| 7 | Error boundary global | 0 | S |
| 8 | Páginas legales | 2 | M |
| 9 | Emails transaccionales | 2 | L |
| 10 | Pasarela de pago | 2 | L |
| 11 | Probar conexión en setup | 1 | M |
| 12 | Envío/moneda configurables y fuente única | 1 | M |
| 13 | Tests de adaptadores y E2E | 0 | L |
| 14 | CSP y cabeceras de seguridad | 4 | S |
| 15 | Reconfigurar/reparar desde Ajustes | 1 | M |
| 16 | Pedidos: filtros, historial y export | 3 | M |
| 17 | Albarán/factura imprimible | 3 | L |
| 18 | SEO por ruta + sitemap | 2 | M |
| 19 | Cuenta de cliente | 2 | L |
| 20 | Informes del panel | 3 | L |

## Deuda técnica detectada

- `supabase/schema.sql` comenta `src/lib/pricing.ts`, ruta antigua tras el refactor.
- Los precios de envío están duplicados en `pricing.ts` y en la función SQL: deben salir de una sola configuración.
- `lookup_order` no tiene rate limiting: permite probar combinaciones de número + correo.
- El `setup` vive en localStorage: limpiar el navegador "desinstala" la tienda.
- El worker no tiene cabeceras de seguridad ni CSP.
- No hay error boundary: un error de render deja la pantalla en blanco.
- La cuenta admin solo se crea a mano en Supabase.

## Decisiones pendientes

- ¿El despliegue será una sola tienda por instalación o multi-tenant?
- ¿La instalación podrá hacerse sin Supabase (solo Cloudflare D1)?
- ¿Pago con tarjeta desde el inicio o solo transferencia/contra entrega?
- ¿Habrá cuentas de cliente o solo compra como invitado?
- ¿Idiomas: solo español o i18n desde el principio?
