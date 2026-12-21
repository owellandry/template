import { useCallback, useEffect, useRef, useState } from "react";
import { orderNotification, shouldNotify } from "@/domain/notifications/order-notice";
import type { NewOrderNotice } from "@/domain/order/order";

const NOTIFY_KEY = "casa-lote-order-notifications";
const ADMIN_MANIFEST_API = "/api/admin-manifest";
const ADMIN_MANIFEST_STATIC = "/admin.webmanifest";

/** Mientras el panel está abierto, la PWA instalable es la del panel (nombre, ámbito y arranque en /admin). */
export function useAdminManifest(): void {
  useEffect(() => {
    const link = document.querySelector<HTMLLinkElement>('link[rel="manifest"]');
    if (!link) return;
    const original = link.getAttribute("href");
    let live = true;
    // El Worker pone el nombre de la marca; sin Worker (sitio estático) vale el archivo fijo.
    void fetch(ADMIN_MANIFEST_API, { method: "HEAD" })
      .then((response) => (response.ok ? ADMIN_MANIFEST_API : ADMIN_MANIFEST_STATIC))
      .catch(() => ADMIN_MANIFEST_STATIC)
      .then((href) => {
        if (live) link.setAttribute("href", href);
      });
    return () => {
      live = false;
      if (original) link.setAttribute("href", original);
    };
  }, []);
}

function currentPermission(): NotificationPermission | "unsupported" {
  return typeof Notification === "undefined" ? "unsupported" : Notification.permission;
}

async function show(text: NonNullable<ReturnType<typeof orderNotification>>): Promise<void> {
  const options = { body: text.body, tag: text.tag, icon: "/icon-192.png", data: { url: text.url } };
  try {
    // En el móvil (PWA instalada) hace falta pasar por el service worker.
    const registration = await navigator.serviceWorker?.getRegistration();
    if (registration) {
      await registration.showNotification(text.title, options);
      return;
    }
  } catch {
    // Cae al constructor.
  }
  try {
    new Notification(text.title, options);
  } catch {
    // Sin avisos del navegador: queda el aviso dentro del panel.
  }
}

/**
 * Avisos del navegador de pedidos nuevos (Notifications API). Solo con permiso explícito: se pide al
 * activarlos, nunca al cargar. Solo avisa con el panel fuera de vista; con el panel a la vista sale el aviso interno.
 * No es Web Push: con la app cerrada no llegan (ver docs/panel-movil.md).
 */
export function useOrderNotifications(newOrders: NewOrderNotice[]) {
  const [permission, setPermission] = useState(currentPermission);
  const [enabled, setEnabled] = useState(() => {
    try {
      return localStorage.getItem(NOTIFY_KEY) === "on";
    } catch {
      return false;
    }
  });
  const previous = useRef(0);

  useEffect(() => {
    const count = newOrders.length;
    if (
      shouldNotify({
        enabled,
        permission: currentPermission(),
        visible: document.visibilityState === "visible",
        newCount: count,
        previousCount: previous.current,
      })
    ) {
      const text = orderNotification(newOrders);
      if (text) void show(text);
    }
    previous.current = count;
  }, [newOrders, enabled]);

  const toggle = useCallback(async () => {
    const next = !enabled;
    if (next) {
      if (typeof Notification === "undefined") return;
      const result = Notification.permission === "default" ? await Notification.requestPermission() : Notification.permission;
      setPermission(result);
      if (result !== "granted") return;
    }
    setEnabled(next);
    try {
      localStorage.setItem(NOTIFY_KEY, next ? "on" : "off");
    } catch {
      // Sin almacenamiento: dura lo que dure la pestaña.
    }
  }, [enabled]);

  return { permission, enabled: enabled && permission === "granted", supported: permission !== "unsupported", toggle };
}
