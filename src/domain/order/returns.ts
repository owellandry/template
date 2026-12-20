import type { OrderStatus, ReturnReason } from "./order";

export const returnReasons: Record<ReturnReason, string> = {
  defectuoso: "Llegó defectuoso o roto",
  no_es_lo_esperado: "No es lo que esperaba",
  talla: "No me queda bien",
  llego_tarde: "Llegó demasiado tarde",
  otro: "Otro motivo",
};

export function isReturnReason(value: unknown): value is ReturnReason {
  return typeof value === "string" && value in returnReasons;
}

/** Solo se pide la devolución de un pedido ya entregado. */
export function canRequestReturn(status: OrderStatus): boolean {
  return status === "entregado";
}

export function normalizeReturnRequest(input: { reason: string; comment: string }): {
  reason: ReturnReason;
  comment: string;
} {
  if (!isReturnReason(input.reason)) throw new Error("Elige el motivo de la devolución.");
  const comment = input.comment.trim();
  if (comment.length > 500) throw new Error("El comentario es demasiado largo.");
  if (input.reason === "otro" && comment.length < 5) {
    throw new Error("Cuéntanos brevemente qué pasó.");
  }
  return { reason: input.reason, comment };
}
