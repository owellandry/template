export const motifs = [
  "lamp",
  "cup",
  "notebook",
  "soap",
  "bag",
  "candle",
  "earring",
  "blanket",
] as const;

export type Motif = (typeof motifs)[number];
export type SupplierStock = "disponible" | "bajo" | "agotado";

/** Una combinación de talla y color, con su precio y su stock. `stock: null` = sin control. */
export type ProductVariant = {
  id: string;
  size: string;
  color: string;
  supplierSku: string;
  costCents: number;
  priceCents: number;
  stock: number | null;
};

export type VariantInput = Omit<ProductVariant, "id"> & { id?: string };

export type Product = {
  id: string;
  supplierId: string;
  name: string;
  slug: string;
  description: string;
  category: string;
  /** Foto de portada: siempre es la primera de `images`. */
  imageUrl: string;
  images: string[];
  motif: Motif;
  swatch: string;
  supplierSku: string;
  costCents: number;
  priceCents: number;
  leadDays: number;
  supplierStock: SupplierStock;
  /** Unidades en stock de la pieza sin variantes. `null` = sin control de stock. */
  stock: number | null;
  variants: ProductVariant[];
  active: boolean;
  featured: boolean;
  archived?: boolean;
  createdAt: string;
};

export type ProductInput = Omit<
  Product,
  "id" | "createdAt" | "slug" | "images" | "stock" | "variants"
> & {
  id?: string;
  slug?: string;
  images?: string[];
  stock?: number | null;
  variants?: VariantInput[];
};
