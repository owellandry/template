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

export type Product = {
  id: string;
  supplierId: string;
  name: string;
  slug: string;
  description: string;
  category: string;
  imageUrl: string;
  motif: Motif;
  swatch: string;
  supplierSku: string;
  costCents: number;
  priceCents: number;
  leadDays: number;
  supplierStock: SupplierStock;
  active: boolean;
  featured: boolean;
  createdAt: string;
};

export type ProductInput = Omit<Product, "id" | "createdAt" | "slug"> & {
  id?: string;
  slug?: string;
};
