import type { NewOrderNotice } from "@/domain/order/order";
import { euros } from "@/domain/shared/money";

export type NotificationText = { title: string; body: string; tag: string; url: string };

/** Texto del aviso del navegador para los pedidos nuevos. `tag` agrupa para no apilar avisos repetidos. */
export function orderNotification(notices: NewOrderNotice[]): NotificationText | null {
  const [first] = notices;
  if (!first) return null;
  if (notices.length === 1) {
    return {
      title: `Pedido nuevo: ${first.number}`,
      body: `${first.customerName} · ${euros(first.totalCents)}`,
      tag: "pedido-nuevo",
      url: `/admin/pedidos/${first.id}`,
    };
  }
  const total = notices.reduce((sum, notice) => sum + notice.totalCents, 0);
  return {
    title: `${notices.length} pedidos nuevos`,
    body: `${euros(total)} en total`,
    tag: "pedido-nuevo",
    url: "/admin/pedidos",
  };
}

export type NotifyInput = {
  /** El usuario ha activado los avisos en el panel. */
  enabled: boolean;
  permission: NotificationPermission | "unsupported";
  /** La pestaña o la app se ve ahora mismo (en ese caso ya sale el aviso dentro del panel). */
  visible: boolean;
  newCount: number;
  previousCount: number;
};

/** Solo avisa con permiso concedido, activado por el usuario, con la app fuera de vista y pedidos nuevos. */
export function shouldNotify(input: NotifyInput): boolean {
  return input.enabled && input.permission === "granted" && !input.visible && input.newCount > input.previousCount;
}
