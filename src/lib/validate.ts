import type { Product, ProductInput, Supplier, SupplierInput } from "./types";
import { motifs } from "./types";
import { isEmail, safeImage, uniqueSlug } from "./text";

export function normalizeProduct(
  input: ProductInput,
  existing: Product[],
  suppliers: Supplier[],
): Omit<Product, "createdAt"> {
  const name = input.name.trim();
  if (name.length < 2 || name.length > 80) {
    throw new Error("El nombre tiene que tener entre 2 y 80 caracteres.");
  }
  const supplier = suppliers.find((entry) => entry.id === input.supplierId);
  if (!supplier) throw new Error("Elige un proveedor.");

  const description = input.description.trim();
  if (description.length < 10 || description.length > 600) {
    throw new Error("Describe la pieza en una frase, entre 10 y 600 caracteres.");
  }
  const category = input.category.trim();
  if (category.length < 2 || category.length > 40) throw new Error("Escribe una categoría.");

  const supplierSku = input.supplierSku.trim();
  if (supplierSku.length < 2 || supplierSku.length > 40) {
    throw new Error("Falta el SKU del proveedor.");
  }
  if (!Number.isInteger(input.priceCents) || input.priceCents <= 0 || input.priceCents > 10_000_000) {
    throw new Error("El precio de venta tiene que ser mayor que cero.");
  }
  if (!Number.isInteger(input.costCents) || input.costCents < 0 || input.costCents > 10_000_000) {
    throw new Error("El coste no es válido.");
  }
  if (!Number.isInteger(input.leadDays) || input.leadDays < 1 || input.leadDays > 90) {
    throw new Error("Los días de entrega tienen que estar entre 1 y 90.");
  }
  if (!/^#[0-9a-fA-F]{6}$/.test(input.swatch)) {
    throw new Error("El color tiene que ser un hex como #c45c26.");
  }
  if (!motifs.includes(input.motif)) throw new Error("Elige un dibujo.");
  if (!["disponible", "bajo", "agotado"].includes(input.supplierStock)) {
    throw new Error("El stock del taller no es válido.");
  }

  const imageUrl = input.imageUrl.trim();
  if (imageUrl && !safeImage(imageUrl)) {
    throw new Error("La foto tiene que ser una URL http o https.");
  }

  const slug = uniqueSlug(input.slug?.trim() || name, existing, input.id);
  return {
    id: input.id ?? "",
    supplierId: supplier.id,
    name,
    slug,
    description,
    category,
    imageUrl,
    motif: input.motif,
    swatch: input.swatch.toLowerCase(),
    supplierSku,
    costCents: input.costCents,
    priceCents: input.priceCents,
    leadDays: input.leadDays,
    supplierStock: input.supplierStock,
    active: input.active,
    featured: input.featured,
  };
}

export function normalizeSupplier(input: SupplierInput): Omit<Supplier, "id" | "createdAt"> & { id?: string } {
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
