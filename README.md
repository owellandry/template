# Casa Lote

Tienda pequeña y panel para vender sin almacén. El cliente paga en la web. Tú mandas el pedido al taller, con su SKU y la dirección de entrega.

Hecha con React, TypeScript, Supabase y Cloudflare Workers.

## Estructura

Arquitectura hexagonal con módulos pequeños, divididos por concepto:

- `src/domain/` — el núcleo: tipos y reglas puras (producto, proveedor, pedido, cesta, pago, precios). No importa React ni infraestructura.
- `src/application/` — puertos (interfaces de repositorios y autenticación) y el estado de la tienda (`ShopProvider`).
- `src/infrastructure/` — adaptadores de salida: demo en localStorage, Supabase y persistencia de la cesta.
- `src/ui/` — adaptadores de entrada: páginas, layouts, componentes y estilos.
- `src/app/` — arranque y rutas.
- `tests/` — pruebas del dominio y de los datos de ejemplo.

## Probarla

```bash
bun install
bun run dev
```

Abre la dirección que imprime Vite. Entra al panel con cualquier correo y la clave `lote`. Los datos de la demo se quedan en este navegador.

## Conectar Supabase

1. Crea un proyecto en [supabase.com](https://supabase.com).
2. En el SQL Editor, ejecuta `supabase/schema.sql`.
3. Crea tu usuario en Authentication → Users. Para la primera prueba puedes desactivar Confirm email.
4. Haz admin a ese usuario:

```sql
update public.profiles
set role = 'admin'
where id = (select id from auth.users where email = 'tu@correo.com');
```

5. Copia `.env.example` a `.env` y pon la URL del proyecto y la clave **anon**. No pongas la `service_role` en la web.
6. Reinicia `bun run dev`.

El precio lo calcula la base de datos al crear el pedido. El navegador no puede inventárselo.

## Publicar en Cloudflare

La guía de Workers para React + Vite está en la documentación de Cloudflare. Este repo ya trae `cloudflare.config.ts` y el plugin de Vite.

```bash
bunx cf auth login
bun run deploy
```

`bun run build` mete `VITE_SUPABASE_URL` y `VITE_SUPABASE_ANON_KEY` dentro del JavaScript. Tienen que existir en el entorno antes de construir. Si Cloudflare construye el proyecto, ponlas como variables de build.

El worker responde en `/api/health`. La tienda es la página estática y, al recargar una ruta, Cloudflare devuelve `index.html`.

## Qué hace el panel

- Cola de pedidos por cobrar y por mandar al proveedor.
- Ficha de cada pieza con coste, precio y margen. El cliente no ve el coste.
- Un texto por taller, listo para copiar, con la dirección del cliente y el SKU.
- Proveedores. Si archivas uno, sus piezas se ocultan.

El cobro es manual: transferencia o contra entrega. No hay pasarela de tarjeta. El IBAN se cambia en `src/domain/shared/brand.ts`.

El envío son 4,90 €, y gratis desde 50 €. Esos números están en `src/domain/pricing/pricing.ts` y en `supabase/schema.sql`: si cambias uno, cambia el otro.
