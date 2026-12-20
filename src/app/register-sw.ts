/** Registra el service worker mínimo (solo en producción; en desarrollo estorbaría con el HMR). */
export function registerServiceWorker(): void {
  if (!import.meta.env.PROD || !("serviceWorker" in navigator)) return;
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("/sw.js").catch(() => {
      // Sin service worker la tienda funciona igual.
    });
  });
}
