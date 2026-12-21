# Panel en el móvil (PWA)

En vez de una app nativa, el panel es **instalable como PWA** (y la app nativa queda fuera de alcance).

- **Manifest propio**: el panel usa `/api/admin-manifest` (Worker; nombre «Panel <marca>» leído de la instalación)
  o, sin Worker, `/admin.webmanifest` (estático). `scope: /admin`, `start_url: /admin`, `display: standalone`,
  los mismos iconos que la tienda. `AdminShell` cambia el `<link rel="manifest">` al entrar al panel y lo
  restaura al salir, así que desde `/admin` el navegador ofrece «Instalar Panel …» y desde la tienda, la tienda.
  Para instalarlo hace falta HTTPS (producción o `localhost`).
- **Service worker**: `public/sw.js` solo cachea `/assets/*` con hash del mismo origen. No toca `/admin`,
  `/proveedor`, `/api`, navegaciones, peticiones con `Authorization` ni otros orígenes (Supabase), así que no
  guarda pedidos, clientes ni tokens. Hay un test que lo comprueba.
- **Avisos de pedidos nuevos**: casilla «Avisos del navegador» en la columna del panel. Pide permiso
  (`Notification.requestPermission`) solo al activarla, nunca al cargar. Reutiliza el aviso en tiempo real de
  `AdminShell` (`newOrders`, Supabase Realtime o evento `storage` en demo) y muestra la notificación solo si
  la app no está a la vista (si lo está, ya sale el aviso interno). En la PWA instalada pasa por
  `registration.showNotification`; al tocarla se abre `/admin/pedidos`.

## Límites

- **No es Web Push**: con la app o la pestaña cerradas no llegan avisos. Hacerlo exige claves VAPID, tabla de
  suscripciones y un envío desde el Worker al crear el pedido; queda para más adelante.
- Sin modo sin conexión: el panel siempre necesita red (a propósito, para no guardar datos privados).
- iOS solo permite notificaciones de PWAs añadidas a la pantalla de inicio (iOS 16.4+).
- **App nativa (Android/iOS)**: fuera de alcance. Si hiciera falta (push fiable, cámara para fotos de
  producto), se podría envolver esta misma PWA con Capacitor o TWA.
