# Multi-tenant: diseño (diseñado, no implementado)

**Decisión actual: una tienda por despliegue.** Este documento describe cómo se haría si algún día se necesita
atender varias tiendas desde el mismo despliegue. Nada de esto está implementado.

## Modelo de datos

- Tabla `tenants` (`id`, `slug`, `name`, `created_at`, `status`) y tabla `tenant_domains` (`domain` único →
  `tenant_id`, `primary boolean`).
- `tenant_id uuid not null references tenants` en **todas** las tablas de negocio: `suppliers`, `products`,
  `product_variants`, `orders`, `order_items`, `order_events`, `coupons`, `order_returns`, `invoices`,
  `invoice_records`, `invoice_counters` (serie y contador **por tenant**), `shop_settings` (una fila por
  tenant, la clave deja de ser `true`), `newsletter_subscribers`, `audit_log`, `supplier_feeds`.
  `profiles` pasa a `tenant_members (user_id, tenant_id, role)` porque una persona puede administrar varias.
- Unicidades que hoy son globales pasan a ser por tenant: `products.slug`, `orders.number`,
  `coupons.code`, `invoices (series, number)`. La secuencia `order_number_seq` pasa a contador por tenant.
- Cadena Veri*factu: **una cadena por tenant** (cada tenant tiene su NIF y su propio sistema).

## RLS por tenant

- El tenant de la sesión sale de un claim del JWT (`app_metadata.tenant_id`, o una lista si hay varios) o de
  `tenant_members`. Funciones `current_tenant_id()` y `is_admin()` pasan a ser `is_admin(tenant)`.
- Cada política añade `tenant_id = current_tenant_id()`. Lectura pública de catálogo: la tienda anónima manda
  el tenant resuelto por dominio (cabecera/parametro validado en el servidor, no en el cliente) a funciones
  `security definer`, porque el rol `anon` no tiene claim de tenant.
- Las RPC (`place_order`, `lookup_order`, `issue_invoice`, `bought_together`, `supplier_*`, `apply_stock_changes`)
  reciben o infieren el tenant y lo comprueban en cada consulta. Es el punto de mayor riesgo: un
  `where` olvidado filtra datos entre tiendas. Hay que cubrirlo con una batería de tests de RLS contra un
  Postgres real (no existe hoy).
- Un `super_admin` de plataforma queda fuera de los tenants (rol en una tabla aparte).

## Resolución por dominio en el Worker

- `tenant_domains` se cachea en KV (`domain:<host>` → `tenant_id`, TTL corto) y el Worker lo resuelve al principio de
  `handleRequest` a partir de `Host`. Dominio desconocido → 404 o página de alta.
- `cloudflare.config.ts` pasa de `domains` fijos a rutas con comodín (`*.plataforma.com`) y dominios
  personalizados de Cloudflare for SaaS (certificados por tenant).
- El contexto del router lleva `tenant`; sitemap, health, pagos, emails, cron e imágenes lo usan.

## KV, R2 y secretos por tenant

- KV: prefijo `t:<tenant_id>:` en la instalación (`setup`), en el rate limit y en los caches. La instalación
  (`SETUP_KV`) pasa a ser por tenant; `/setup` se sustituye por un alta de tenant con permisos de plataforma.
- R2: claves `tenants/<id>/products/<hash>`; el Worker comprueba el prefijo al servir.
- Stripe y Resend: claves **por tenant** (Stripe Connect, o una cuenta por tenant), guardadas cifradas en una tabla
  de secretos; el `SETUP_TOKEN` y la service role son de plataforma.
- Cron: una pasada que recorre tenants en lotes con límites de tiempo (hoy cada cron ya itera sobre una sola tienda).
- Frontend: marca, tema y datos fiscales se cargan por tenant; `src/domain/shared/brand.ts` deja de ser un
  singleton de módulo y pasa a un contexto.

## Coste, riesgos y alternativa

- Esfuerzo estimado: XL (migración de esquema y datos, reescritura de RPC y políticas, router y KV, facturación
  por tenant, pruebas de aislamiento). Riesgo principal: fugas entre tenants; secundario: límites de Workers
  (CPU, subrequests por cron), cuotas de Supabase compartidas, soporte y facturación a los tenants.
- Alternativa más barata: **un despliegue por tienda** (Worker, KV y proyecto de Supabase propios, mismo código y
  pipeline). Aislamiento total, sin cambios de código y despliegue en minutos con `cloudflare.config.ts`; el
  coste es operativo (N proyectos). Es la opción vigente.
