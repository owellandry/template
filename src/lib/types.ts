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
export type OrderStatus =
  | "nuevo"
  | "pagado"
  | "al_proveedor"
  | "en_transito"
  | "entregado"
  | "cancelado";
export type PaymentMethod = "transferencia" | "contra_entrega";

export type Supplier = {
  id: string;
  name: string;
  contactEmail: string;
  country: string;
  leadDays: number;
  notes: string;
  active: boolean;
  createdAt: string;
};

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

export type SupplierInput = Omit<Supplier, "id" | "createdAt"> & {
  id?: string;
};

export type OrderItem = {
  id: string;
  productId: string;
  supplierId: string;
  name: string;
  supplierSku: string;
  qty: number;
  unitPriceCents: number;
  unitCostCents: number;
};

export type Order = {
  id: string;
  number: string;
  status: OrderStatus;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  addressLine: string;
  city: string;
  postalCode: string;
  country: string;
  notes: string;
  paymentMethod: PaymentMethod;
  subtotalCents: number;
  shippingCents: number;
  totalCents: number;
  costCents: number;
  supplierRef: string;
  createdAt: string;
  items: OrderItem[];
};

export type PublicOrder = {
  number: string;
  status: OrderStatus;
  createdAt: string;
  totalCents: number;
  customerName: string;
  city: string;
  items: { name: string; qty: number }[];
};

export type CheckoutInput = {
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  addressLine: string;
  city: string;
  postalCode: string;
  country: string;
  notes: string;
  paymentMethod: PaymentMethod;
  items: { productId: string; qty: number }[];
};

export type CartLine = { productId: string; qty: number };
