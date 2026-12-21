// Service worker mínimo: solo guarda en caché los archivos estáticos con hash (/assets/*),
// que nunca cambian. No toca /api, /admin, /setup ni las navegaciones: el HTML y los datos
// siempre vienen de la red, así que no hay versiones viejas de la tienda ni del panel.
const CACHE = "casa-lote-assets-v1";

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;
  // Nunca se guarda nada con credenciales ni del panel: ni peticiones con Authorization,
  // ni /admin, /proveedor, /api, ni otros orígenes (Supabase). Solo /assets/* con hash.
  if (request.headers.has("authorization")) return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin || !url.pathname.startsWith("/assets/")) return;
  event.respondWith(
    caches.open(CACHE).then(async (cache) => {
      const hit = await cache.match(request);
      if (hit) return hit;
      const response = await fetch(request);
      if (response.ok) cache.put(request, response.clone());
      return response;
    }),
  );
});

// Aviso de pedido nuevo (lo muestra el panel con showNotification): al tocarlo se abre o se enfoca el panel.
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const target = (event.notification.data && event.notification.data.url) || "/admin/pedidos";
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((clients) => {
      const open = clients.find((client) => new URL(client.url).pathname.startsWith("/admin"));
      if (open && "focus" in open) {
        if ("navigate" in open) open.navigate(target).catch(() => undefined);
        return open.focus();
      }
      return self.clients.openWindow(target);
    }),
  );
});
