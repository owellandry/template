export function friendly(message: string, code?: string): Error {
  if (code === "23503") {
    return new Error("No se puede borrar porque ya está en un pedido o tiene piezas.");
  }
  if (code === "23505") return new Error("Ya hay otra ficha con ese enlace.");
  if (/relation|schema cache|does not exist/i.test(message)) {
    return new Error("Supabase responde, pero faltan las tablas. Ejecuta supabase/schema.sql en el editor SQL.");
  }
  return new Error(message);
}

export function raise(error: { message: string; code?: string } | null): void {
  if (error) throw friendly(error.message, error.code);
}
