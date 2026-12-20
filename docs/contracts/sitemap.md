# Contrato: `GET /sitemap.xml`

El sitemap es dinámico (incluye los productos activos), así que lo sirve el Worker. `public/robots.txt` es estático y bloquea `/admin`, `/setup` y `/api/`.

## Generador

`buildSitemap(origin, products)` en `src/domain/seo/sitemap.ts` es una función pura:

```ts
import { buildSitemap } from "../src/domain/seo/sitemap";
const xml = buildSitemap("https://mitienda.com", [{ slug: "taza-verde", updatedAt: "2026-01-02T00:00:00Z" }]);
```

- `origin`: origen público, por ejemplo `new URL(request.url).origin`.
- `products`: solo los productos activos (`{ slug, updatedAt? }`). `updatedAt` es opcional (ISO 8601).
- Devuelve el XML con las rutas públicas fijas (`/`, `/catalogo`, `/seguimiento`, `/legal/terminos`, `/legal/privacidad`, `/legal/cookies`, `/legal/aviso-legal`, `/legal/devoluciones`) y `/producto/:slug`. Nunca incluye `/admin` ni `/setup`.

## Endpoint (ya cableado en el Worker)

| | |
|---|---|
| Método y ruta | `GET /sitemap.xml` |
| Respuesta | `200`, `Content-Type: application/xml; charset=utf-8` |
| Caché | `Cache-Control: public, max-age=3600` |
| Datos | Productos activos de Supabase con la clave anon: `GET {SUPABASE_URL}/rest/v1/products?select=slug,created_at&active=eq.true` (la RLS ya permite leer las activas). En modo demo (sin Supabase) devolver solo las rutas fijas: `buildSitemap(origin, [])`. |
| Errores | Si falla Supabase, responder con `buildSitemap(origin, [])` (no un 5xx: es mejor un sitemap parcial). |

Implementación: `worker/sitemap-api.ts` (`sitemapEndpoint`) importa `buildSitemap` de `src/domain/seo/sitemap.ts`; ya no hay un segundo generador en el Worker.

## `GET /robots.txt`

El protocolo exige que `Sitemap:` sea una URL absoluta, así que el Worker sirve `/robots.txt` dinámico con `buildRobots(origin)` (mismas reglas que `public/robots.txt`, más `Sitemap: <PUBLIC_URL o origen>/sitemap.xml`). `public/robots.txt` queda como copia estática de reserva (por ejemplo con `vite preview`, sin Worker).
