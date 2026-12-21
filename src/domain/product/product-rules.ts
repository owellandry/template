import type { Product, ProductInput, ProductVariant, VariantInput } from "./product";
import { motifs } from "./product";
import { MAX_IMAGES } from "@/domain/image/image";
import { variantLabel } from "./stock";
import type { Supplier } from "@/domain/supplier/supplier";
import { safeImage, uniqueSlug } from "@/domain/shared/text";

export type NormalizedVariant = Omit<ProductVariant, "id"> & { id?: string };

const MAX_VARIANTS = 30;
const MAX_STOCK = 100_000;

export function normalizeStock(value: number | null | undefined, what: string): number | null {
  if (value === null || value === undefined) return null;
  if (!Number.isInteger(value) || value < 0 || value > MAX_STOCK) {
    throw new Error(`${what} tiene que ser un número entero, de 0 a ${MAX_STOCK}.`);
  }
  return value;
}

export function normalizeVariants(
  variants: VariantInput[],
  baseSku: string,
): NormalizedVariant[] {
  if (variants.length > MAX_VARIANTS) throw new Error(`Hay demasiadas variantes (máximo ${MAX_VARIANTS}).`);
  const seen = new Set<string>();
  return variants.map((variant, index) => {
    const size = variant.size.trim();
    const color = variant.color.trim();
    if (!size && !color) throw new Error(`La variante ${index + 1} necesita talla o color.`);
    if (size.length > 20 || color.length > 30) throw new Error(`La talla o el color de la variante ${index + 1} es demasiado largo.`);
    const label = variantLabel({ size, color }).toLowerCase();
    if (seen.has(label)) throw new Error(`La variante «${variantLabel({ size, color })}» está repetida.`);
    seen.add(label);
    if (!Number.isInteger(variant.priceCents) || variant.priceCents <= 0 || variant.priceCents > 10_000_000) {
      throw new Error(`El precio de la variante «${variantLabel({ size, color })}» tiene que ser mayor que cero.`);
    }
    if (!Number.isInteger(variant.costCents) || variant.costCents < 0 || variant.costCents > 10_000_000) {
      throw new Error(`El coste de la variante «${variantLabel({ size, color })}» no es válido.`);
    }
    const sku = variant.supplierSku.trim() || `${baseSku}-${index + 1}`;
    if (sku.length < 2 || sku.length > 40) throw new Error("El SKU de una variante no es válido.");
    return {
      id: variant.id,
      size,
      color,
      supplierSku: sku,
      costCents: variant.costCents,
      priceCents: variant.priceCents,
      stock: normalizeStock(variant.stock, `El stock de «${variantLabel({ size, color })}»`),
    };
  });
}

export function normalizeProduct(
  input: ProductInput,
  existing: Product[],
  suppliers: Supplier[],
): Omit<Product, "createdAt" | "variants"> & { variants: NormalizedVariant[] } {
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

  const requested = input.images ?? (input.imageUrl.trim() ? [input.imageUrl] : []);
  if (requested.length > MAX_IMAGES) throw new Error(`Máximo ${MAX_IMAGES} fotos por pieza.`);
  const images = [...new Set(requested.map((entry) => entry.trim()))].map((entry) => {
    const clean = safeImage(entry);
    if (!clean) throw new Error("Las fotos tienen que ser una URL http o https, o una imagen subida.");
    return clean;
  });
  const imageUrl = images[0] ?? "";
  const variants = normalizeVariants(input.variants ?? [], supplierSku);
  const stock = variants.length > 0 ? null : normalizeStock(input.stock, "El stock");
  // Con variantes, el precio de la ficha es el de la más barata.
  const cheapest = variants.reduce<(typeof variants)[number] | null>(
    (best, variant) => (!best || variant.priceCents < best.priceCents ? variant : best),
    null,
  );

  const slug = uniqueSlug(input.slug?.trim() || name, existing, input.id);
  return {
    id: input.id ?? "",
    supplierId: supplier.id,
    name,
    slug,
    description,
    category,
    imageUrl,
    images,
    motif: input.motif,
    swatch: input.swatch.toLowerCase(),
    supplierSku,
    costCents: cheapest ? cheapest.costCents : input.costCents,
    priceCents: cheapest ? cheapest.priceCents : input.priceCents,
    stock,
    variants,
    leadDays: input.leadDays,
    supplierStock: input.supplierStock,
    active: input.archived ? false : input.active,
    featured: input.featured,
    archived: input.archived === true,
  };
}
