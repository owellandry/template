import type { Product, ProductInput } from "./product";
import { uniqueSlug } from "@/domain/shared/text";

/** Convierte una pieza guardada en la entrada del repositorio (para volver a guardarla con cambios). */
export function productToInput(product: Product): ProductInput {
  return {
    id: product.id,
    supplierId: product.supplierId,
    name: product.name,
    slug: product.slug,
    description: product.description,
    category: product.category,
    imageUrl: product.imageUrl,
    images: [...product.images],
    motif: product.motif,
    swatch: product.swatch,
    supplierSku: product.supplierSku,
    costCents: product.costCents,
    priceCents: product.priceCents,
    stock: product.stock,
    variants: product.variants.map((variant) => ({ ...variant })),
    leadDays: product.leadDays,
    supplierStock: product.supplierStock,
    active: product.active,
    featured: product.featured,
    archived: product.archived === true,
  };
}

/** Una copia para editar: oculta, sin destacar, con otro nombre, slug y SKU. Sin id: el repositorio le da uno. */
export function duplicateInput(product: Product, existing: Product[]): ProductInput {
  const name = `${product.name} (copia)`.slice(0, 80);
  const slug = uniqueSlug(name, existing);
  const input = productToInput(product);
  const { id: _id, ...rest } = input;
  return {
    ...rest,
    name,
    slug,
    supplierSku: `${product.supplierSku}-COPIA`.slice(0, 40),
    variants: (input.variants ?? []).map((variant, index) => {
      const { id: _variantId, ...copy } = variant;
      return { ...copy, supplierSku: `${variant.supplierSku}-C${index + 1}`.slice(0, 40) };
    }),
    active: false,
    featured: false,
    archived: false,
  };
}

/** Archivar oculta la pieza de la tienda y del listado por defecto; desarchivar la deja oculta. */
export function archiveInput(product: Product, archived: boolean): ProductInput {
  return { ...productToInput(product), archived, active: archived ? false : product.active };
}

export type BulkPatch = {
  /** Variación del precio de venta en %, p. ej. 10 sube un 10 % y -15 baja un 15 %. */
  pricePercent?: number;
  category?: string;
  active?: boolean;
  supplierId?: string;
};

const MIN_PERCENT = -90;
const MAX_PERCENT = 500;

export function bulkPatchProblem(patch: BulkPatch): string | null {
  const empty =
    patch.pricePercent === undefined &&
    patch.category === undefined &&
    patch.active === undefined &&
    patch.supplierId === undefined;
  if (empty) return "Elige qué quieres cambiar.";
  if (patch.pricePercent !== undefined) {
    if (!Number.isFinite(patch.pricePercent) || patch.pricePercent === 0) return "Escribe un porcentaje distinto de cero.";
    if (patch.pricePercent < MIN_PERCENT || patch.pricePercent > MAX_PERCENT) {
      return `El porcentaje tiene que estar entre ${MIN_PERCENT} y ${MAX_PERCENT}.`;
    }
  }
  if (patch.category !== undefined && (patch.category.trim().length < 2 || patch.category.trim().length > 40)) {
    return "La categoría tiene que tener entre 2 y 40 caracteres.";
  }
  return null;
}

/** Aplica un % al precio en céntimos. Redondea al céntimo y nunca baja de 1. */
export function scaleCents(cents: number, percent: number): number {
  return Math.max(1, Math.round(cents * (1 + percent / 100)));
}

export function applyBulkPatch(product: Product, patch: BulkPatch): ProductInput {
  const input = productToInput(product);
  if (patch.pricePercent !== undefined) {
    const percent = patch.pricePercent;
    input.priceCents = scaleCents(product.priceCents, percent);
    input.variants = (input.variants ?? []).map((variant) => ({
      ...variant,
      priceCents: scaleCents(variant.priceCents, percent),
    }));
  }
  if (patch.category !== undefined) input.category = patch.category.trim();
  if (patch.supplierId !== undefined) input.supplierId = patch.supplierId;
  if (patch.active !== undefined) {
    input.active = patch.active;
    // Mostrar una pieza archivada la saca del archivo.
    if (patch.active) input.archived = false;
  }
  return input;
}

export type ArchiveView = "activas" | "archivadas" | "todas";

export function filterByArchive(products: Product[], view: ArchiveView): Product[] {
  if (view === "todas") return products;
  return products.filter((product) => (product.archived === true) === (view === "archivadas"));
}
