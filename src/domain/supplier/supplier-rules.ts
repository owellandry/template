import type { Supplier, SupplierInput } from "./supplier";
import { isEmail } from "@/domain/shared/text";

export function normalizeSupplier(
  input: SupplierInput,
): Omit<Supplier, "id" | "createdAt"> & { id?: string } {
  const name = input.name.trim();
  if (name.length < 2 || name.length > 80) {
    throw new Error("El nombre del proveedor tiene que tener entre 2 y 80 caracteres.");
  }
  const contactEmail = input.contactEmail.trim().toLowerCase();
  if (!isEmail(contactEmail)) throw new Error("El correo del proveedor no es válido.");
  const country = input.country.trim();
  if (country.length < 2 || country.length > 40) throw new Error("Escribe el país del proveedor.");
  if (!Number.isInteger(input.leadDays) || input.leadDays < 1 || input.leadDays > 90) {
    throw new Error("Los días de entrega tienen que estar entre 1 y 90.");
  }
  const notes = input.notes.trim();
  if (notes.length > 500) throw new Error("La nota del proveedor es demasiado larga.");
  return {
    id: input.id,
    name,
    contactEmail,
    country,
    leadDays: input.leadDays,
    notes,
    active: input.active,
  };
}
