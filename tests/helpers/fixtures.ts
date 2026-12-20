import type { Product, ProductInput } from "@/domain/product/product";
import type { SupplierInput } from "@/domain/supplier/supplier";
import { seedSuppliers } from "@/infrastructure/demo/seed";

export const supplierId = seedSuppliers[0].id;

export function productInput(overrides: Partial<ProductInput> = {}): ProductInput {
  return {
    supplierId,
    name: "Jarra de barro",
    description: "Jarra de barro cocido, ideal para el agua de la mesa.",
    category: "Hogar",
    imageUrl: "",
    motif: "cup",
    swatch: "#C45C26",
    supplierSku: "BL-JARRA",
    costCents: 900,
    priceCents: 2400,
    leadDays: 5,
    supplierStock: "disponible",
    active: true,
    featured: false,
    ...overrides,
  };
}

export function supplierInput(overrides: Partial<SupplierInput> = {}): SupplierInput {
  return {
    name: "Taller Nuevo",
    contactEmail: "Hola@Taller.example",
    country: "España",
    leadDays: 3,
    notes: "",
    active: true,
    ...overrides,
  };
}

export function product(overrides: Partial<Product> = {}): Product {
  return {
    id: "p-1",
    slug: "pieza",
    createdAt: "2026-12-01T00:00:00.000Z",
    ...productInput(),
    images: [],
    stock: null,
    variants: [],
    ...overrides,
  };
}

export function buyer(overrides: Record<string, unknown> = {}) {
  return {
    customerName: "  Ada Lovelace ",
    customerEmail: " ADA@Example.com ",
    customerPhone: "600123123",
    addressLine: "Calle Mayor 1",
    city: "León",
    postalCode: "24001",
    country: "",
    notes: "",
    paymentMethod: "transferencia" as const,
    items: [{ productId: "p-1", qty: 1 }],
    ...overrides,
  };
}
