import { foldText } from "@/domain/shipping/shipping";

export type CommandKind = "pagina" | "pieza" | "pedido" | "accion";

export type Command = {
  id: string;
  kind: CommandKind;
  label: string;
  hint?: string;
  /** Ruta a la que navega. */
  to: string;
  /** Palabras extra por las que se puede encontrar. */
  keywords?: string;
};

export const kindLabels: Record<CommandKind, string> = {
  pagina: "Ir a",
  pieza: "Pieza",
  pedido: "Pedido",
  accion: "Acción",
};

export const adminPages: Command[] = [
  { id: "p-resumen", kind: "pagina", label: "Resumen", to: "/admin", keywords: "inicio dashboard" },
  { id: "p-pedidos", kind: "pagina", label: "Pedidos", to: "/admin/pedidos" },
  { id: "p-piezas", kind: "pagina", label: "Piezas", to: "/admin/productos", keywords: "productos catalogo" },
  { id: "p-proveedores", kind: "pagina", label: "Proveedores", to: "/admin/proveedores" },
  { id: "p-cupones", kind: "pagina", label: "Cupones", to: "/admin/cupones", keywords: "descuentos" },
  { id: "p-informes", kind: "pagina", label: "Informes", to: "/admin/informes", keywords: "ventas margen graficas" },
  { id: "p-equipo", kind: "pagina", label: "Equipo", to: "/admin/equipo", keywords: "admins roles usuarios" },
  { id: "p-auditoria", kind: "pagina", label: "Auditoría", to: "/admin/auditoria", keywords: "cambios registro historial" },
  { id: "p-ajustes", kind: "pagina", label: "Ajustes", to: "/admin/ajustes" },
  { id: "p-apariencia", kind: "pagina", label: "Apariencia", to: "/admin/ajustes?seccion=apariencia", keywords: "tema colores tipografia" },
  { id: "p-respaldo", kind: "pagina", label: "Respaldo", to: "/admin/ajustes?seccion=respaldo", keywords: "exportar importar backup" },
  { id: "a-nueva", kind: "accion", label: "Nueva pieza", to: "/admin/productos/nueva", keywords: "crear anadir" },
  { id: "a-tienda", kind: "accion", label: "Ver la tienda", to: "/" },
];

/** Cuanto más alto, mejor coincide. 0 = no coincide. Todas las palabras de la búsqueda tienen que aparecer. */
export function commandScore(command: Command, query: string): number {
  const words = foldText(query).split(/\s+/).filter(Boolean);
  if (words.length === 0) return 1;
  const label = foldText(command.label);
  const rest = foldText(`${command.hint ?? ""} ${command.keywords ?? ""}`);
  let score = 0;
  for (const word of words) {
    if (label.startsWith(word)) score += 4;
    else if (label.split(/\s+/).some((part) => part.startsWith(word))) score += 3;
    else if (label.includes(word)) score += 2;
    else if (rest.includes(word)) score += 1;
    else return 0;
  }
  return score;
}

export function searchCommands(commands: Command[], query: string, limit = 12): Command[] {
  return commands
    .map((command, index) => ({ command, index, score: commandScore(command, query) }))
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score || a.index - b.index)
    .slice(0, limit)
    .map((entry) => entry.command);
}

export const SHORTCUTS: Array<{ keys: string; description: string }> = [
  { keys: "Ctrl/Cmd + K", description: "Abrir la paleta de comandos" },
  { keys: "?", description: "Mostrar esta ayuda" },
  { keys: "↑ ↓", description: "Moverse por los resultados" },
  { keys: "Enter", description: "Abrir el resultado elegido" },
  { keys: "Esc", description: "Cerrar paleta o ayuda" },
];
