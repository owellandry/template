# Casa Lote

Generador de tiendas: una web preconfigurada, lista para un cliente, que se ajusta paso a paso y queda publicada al terminar.

Pensada para dropshipping y ecommerce: quien vende recibe la web ya montada y la gestiona desde un panel, sin tocar código.

Es la idea de WordPress o Wix, pero ligera: no instalas un CMS entero. Abres `/setup`, completas unos pasos y tienes una tienda completa (escaparate, cesta, pago manual, seguimiento y panel de administración) funcionando en Cloudflare, con Supabase o en modo demo.

Hecha con React, TypeScript, Tailwind, Supabase y Cloudflare Workers.

## Cómo funciona

1. Al desplegar, la app arranca vacía: sin configuración no hay tienda.
2. Cualquier ruta manda a `/setup`, que tiene prioridad sobre todo lo demás.
3. El asistente pide lo necesario paso a paso: marca y datos de cobro, dónde viven los datos, y un resumen antes de instalar.
4. Al terminar, el sitio queda disponible y `/setup` se deshabilita: no se puede volver a entrar.
5. En desarrollo se puede reiniciar la instalación desde el propio `/setup`.

La **pasarela de pago todavía no se toca**: el cobro es manual (transferencia o contra entrega) hasta que se decida el proveedor. El resto de la configuración sí se puede ajustar en la instalación.

## Roles

La app se reparte en tres perfiles:

- **Super admin (desarrollador)**: hace la instalación en `/setup`, conecta los datos y entrega la web lista.
- **Admin (quien vende)**: gestiona la tienda desde el panel: catálogo, proveedores, pedidos, ajustes y la personalización del sitio.
- **Cliente (comprador)**: usa la tienda pública, compra y sigue su pedido.

El super admin deja todo instalado, el admin lo ajusta y vende, y el cliente solo ve la web. Los componentes de la interfaz (header, navbar, footer, colores, tipografía) están pensados para personalizarse desde el panel; eso está en el roadmap.

## Probarla

```bash
bun install
bun run dev
```

Abre la dirección que imprime Vite: te llevará a `/setup`. Elige el modo **demo** para probar sin configurar nada. Entras al panel con cualquier correo y la clave `lote`; los datos se quedan en este navegador.

Para probar con datos reales, elige **Supabase** en el paso de datos y sigue la sección siguiente.

```bash
bun run test       # pruebas del dominio
bun run typecheck  # TypeScript en modo estricto
bun run build      # build de producción
```

## Conectar Supabase

El asistente pide la URL del proyecto y la clave **anon**. Antes de instalarlo:

1. Crea un proyecto en [supabase.com](https://supabase.com).
2. En el SQL Editor, ejecuta `supabase/schema.sql`.
3. Crea tu usuario en Authentication → Users. Para la primera prueba puedes desactivar Confirm email.
4. Haz admin a ese usuario:

```sql
update public.profiles
set role = 'admin'
where id = (select id from auth.users where email = 'tu@correo.com');
```

5. En `/setup`, pega la URL y la clave anon. No pongas la `service_role` en la web.

El precio lo calcula la base de datos al crear el pedido: el navegador no puede inventárselo.

También se puede seguir configurando por variables de entorno (`.env.example` → `.env`) si no usas el asistente.

## Publicar en Cloudflare

La guía de Workers para React + Vite está en la documentación de Cloudflare. Este repo ya trae `cloudflare.config.ts` y el plugin de Vite.

```bash
bunx cf auth login
bun run deploy
```

Si configuras Supabase por variables de entorno, `bun run build` mete `VITE_SUPABASE_URL` y `VITE_SUPABASE_ANON_KEY` dentro del JavaScript y tienen que existir antes de construir. Si usas `/setup`, no hacen falta: la conexión se elige al instalar.

El worker responde en `/api/health`. La tienda es la página estática y, al recargar una ruta, Cloudflare devuelve `index.html`.

## Qué incluye la tienda

- Escaparate: portada, catálogo con filtros, ficha de cada pieza, cesta y pago.
- Seguimiento de pedido por número y correo.
- Panel: cola de pedidos, ficha de cada pieza con coste y margen, proveedores, ajustes e instalación.
- Un texto por taller, listo para copiar, con la dirección del cliente y el SKU.
- Cobro manual: transferencia o contra entrega.

El IBAN se cambia en `src/domain/shared/brand.ts` (o en `/setup`).

El envío son 4,90 €, y gratis desde 50 €. Esos números están en `src/domain/pricing/pricing.ts` y en `supabase/schema.sql`: si cambias uno, cambia el otro.

## Estructura

Arquitectura hexagonal con módulos pequeños, divididos por concepto:

- `src/domain/` — el núcleo: tipos y reglas puras (producto, proveedor, pedido, cesta, pago, precios, instalación). No importa React ni infraestructura.
- `src/application/` — puertos (interfaces de repositorios y autenticación) y el estado de la tienda (`ShopProvider`).
- `src/infrastructure/` — adaptadores de salida: demo en localStorage, Supabase, persistencia de la cesta y de la instalación.
- `src/ui/` — adaptadores de entrada: páginas (incluido el asistente de `/setup`), layouts, componentes y estilos.
- `src/app/` — arranque y rutas públicas/privadas con carga por chunk.
- `tests/` — todas las pruebas.

El plan de lo que falta está en `ROADMAP.md`.
