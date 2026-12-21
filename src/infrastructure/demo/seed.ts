import type { InvoiceRecord } from "@/domain/invoice/verifactu";
import { quote } from "@/domain/pricing/pricing";
import type { PaymentMethod } from "@/domain/checkout/checkout";
import type { Coupon } from "@/domain/coupon/coupon";
import type { Invoice } from "@/domain/order/invoice";
import type { Order, OrderEvent, OrderStatus } from "@/domain/order/order";
import { defaultShippingConfig, type ShippingConfig } from "@/domain/shipping/shipping";
import type { Product } from "@/domain/product/product";
import type { SeedMode } from "@/domain/setup/setup-config";
import type { Supplier } from "@/domain/supplier/supplier";
import type { ThemeConfig } from "@/domain/theme/theme";

export const DEMO_VERSION = 2;

export const seedSuppliers: Supplier[] = [
  {
    id: "11111111-1111-4111-8111-111111111111",
    name: "Barro y Luz",
    contactEmail: "pedidos@barroyluz.example",
    country: "España",
    leadDays: 4,
    notes: "Cerámica y latón. Pide con el SKU y la dirección del cliente. No pongas el precio de venta.",
    active: true,
    createdAt: "2026-11-02T09:00:00.000Z",
  },
  {
    id: "22222222-2222-4222-8222-222222222222",
    name: "Oficina Lino",
    contactEmail: "hola@oficinalino.example",
    country: "Portugal",
    leadDays: 5,
    notes: "Papel y textil. Sale de Oporto.",
    active: true,
    createdAt: "2026-11-02T09:00:00.000Z",
  },
  {
    id: "33333333-3333-4333-8333-333333333333",
    name: "Botica Menor",
    contactEmail: "ciao@boticamenor.example",
    country: "Italia",
    leadDays: 7,
    notes: "Jabón y velas. Confirmación por correo antes de las 16 h.",
    active: true,
    createdAt: "2026-11-02T09:00:00.000Z",
  },
];

const s1 = seedSuppliers[0].id;
const s2 = seedSuppliers[1].id;
const s3 = seedSuppliers[2].id;

export const seedProducts: Product[] = [
  {
    id: "10000000-0000-4000-8000-000000000001",
    supplierId: s1,
    name: "Lámpara de mesa Arcilla",
    slug: "lampara-de-mesa-arcilla",
    description: "Pantalla de barro claro y base baja. Da una luz de mesilla, cálida, no de oficina.",
    category: "Hogar",
    imageUrl: "",
    images: [],
    motif: "lamp",
    swatch: "#e7d2c3",
    supplierSku: "BL-LAMP",
    costCents: 1800,
    priceCents: 4200,
    leadDays: 4,
    supplierStock: "disponible",
    stock: 6,
    variants: [],
    active: true,
    featured: true,
    createdAt: "2026-11-03T09:00:00.000Z",
  },
  {
    id: "10000000-0000-4000-8000-000000000002",
    supplierId: s1,
    name: "Taza de esmalte verde",
    slug: "taza-de-esmalte-verde",
    description: "Esmalte grueso y asa generosa. El taller dice que puede ir al lavavajillas.",
    category: "Cocina",
    imageUrl: "",
    images: [],
    motif: "cup",
    swatch: "#c9d5c4",
    supplierSku: "BL-TAZA",
    costCents: 600,
    priceCents: 1800,
    leadDays: 4,
    supplierStock: "disponible",
    stock: 12,
    variants: [],
    active: true,
    featured: false,
    createdAt: "2026-11-04T09:00:00.000Z",
  },
  {
    id: "10000000-0000-4000-8000-000000000003",
    supplierId: s2,
    name: "Cuaderno de lino",
    slug: "cuaderno-de-lino",
    description: "Tapas rígidas forradas en lino crudo y 96 páginas en blanco.",
    category: "Papelería",
    imageUrl: "",
    images: [],
    motif: "notebook",
    swatch: "#efe6d6",
    supplierSku: "OL-CUAD",
    costCents: 400,
    priceCents: 1400,
    leadDays: 5,
    supplierStock: "bajo",
    stock: 3,
    variants: [],
    active: true,
    featured: false,
    createdAt: "2026-11-05T09:00:00.000Z",
  },
  {
    id: "10000000-0000-4000-8000-000000000004",
    supplierId: s3,
    name: "Jabón de oliva",
    slug: "jabon-de-oliva",
    description: "Pastilla pequeña, hecha en frío y sin perfume añadido.",
    category: "Cuidado",
    imageUrl: "",
    images: [],
    motif: "soap",
    swatch: "#d7e3df",
    supplierSku: "BM-JAB",
    costCents: 250,
    priceCents: 900,
    leadDays: 7,
    supplierStock: "disponible",
    stock: 25,
    variants: [],
    active: true,
    featured: false,
    createdAt: "2026-11-06T09:00:00.000Z",
  },
  {
    id: "10000000-0000-4000-8000-000000000005",
    supplierId: s2,
    name: "Bolsa de lona cruda",
    slug: "bolsa-de-lona-cruda",
    description: "Asas largas, una costura vista y un bolsillo interior. Cabe un libro y el diario.",
    category: "Bolsos",
    imageUrl: "",
    images: [],
    motif: "bag",
    swatch: "#e4d3c4",
    supplierSku: "OL-BOLSA",
    costCents: 1200,
    priceCents: 3600,
    leadDays: 5,
    supplierStock: "disponible",
    stock: 8,
    variants: [],
    active: true,
    featured: true,
    createdAt: "2026-11-07T09:00:00.000Z",
  },
  {
    id: "10000000-0000-4000-8000-000000000006",
    supplierId: s3,
    name: "Vela de cera de soja",
    slug: "vela-de-cera-de-soja",
    description: "Vaso de vidrio ámbar, mecha de algodón y unas cuarenta horas de llama.",
    category: "Hogar",
    imageUrl: "",
    images: [],
    motif: "candle",
    swatch: "#f0e2c8",
    supplierSku: "BM-VELA",
    costCents: 500,
    priceCents: 1600,
    leadDays: 7,
    supplierStock: "disponible",
    stock: 10,
    variants: [],
    active: true,
    featured: false,
    createdAt: "2026-11-08T09:00:00.000Z",
  },
  {
    id: "10000000-0000-4000-8000-000000000007",
    supplierId: s1,
    name: "Pendientes de latón",
    slug: "pendientes-de-laton",
    description: "Aro pequeño con cierre de presión. Hechos a mano, así que cada par varía un poco.",
    category: "Joyería",
    imageUrl: "",
    images: [],
    motif: "earring",
    swatch: "#eadfdf",
    supplierSku: "BL-PEND",
    costCents: 900,
    priceCents: 2800,
    leadDays: 4,
    supplierStock: "bajo",
    stock: null,
    variants: [
      {
        id: "20000000-0000-4000-8000-000000000071",
        size: "Pequeño",
        color: "Latón",
        supplierSku: "BL-PEND-P",
        costCents: 900,
        priceCents: 2800,
        stock: 5,
      },
      {
        id: "20000000-0000-4000-8000-000000000072",
        size: "Grande",
        color: "Latón",
        supplierSku: "BL-PEND-G",
        costCents: 1100,
        priceCents: 3200,
        stock: 2,
      },
    ],
    active: true,
    featured: true,
    createdAt: "2026-11-09T09:00:00.000Z",
  },
  {
    id: "10000000-0000-4000-8000-000000000008",
    supplierId: s2,
    name: "Manta de lana",
    slug: "manta-de-lana",
    description: "Cuadros suaves, tamaño butaca. Pesa, abriga y no parece de catálogo.",
    category: "Textil",
    imageUrl: "",
    images: [],
    motif: "blanket",
    swatch: "#d9cfc4",
    supplierSku: "OL-MANTA",
    costCents: 2900,
    priceCents: 6800,
    leadDays: 5,
    supplierStock: "disponible",
    stock: 4,
    variants: [],
    active: true,
    featured: true,
    createdAt: "2026-11-10T09:00:00.000Z",
  },
];

type Sample = {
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
  supplierRef: string;
  createdAt: string;
  items: { productId: string; qty: number; itemId: string }[];
};

const samples: Sample[] = [
  {
    id: "01000000-0000-4000-8000-000000000001",
    number: "CL-2612-1001",
    status: "entregado",
    customerName: "Ana Ruiz",
    customerEmail: "ana@example.com",
    customerPhone: "600 111 201",
    addressLine: "Calle del Olmo 12, 3º",
    city: "Madrid",
    postalCode: "28012",
    country: "España",
    notes: "",
    paymentMethod: "transferencia",
    supplierRef: "OL-204",
    createdAt: "2026-12-02T10:00:00.000Z",
    items: [{ productId: "10000000-0000-4000-8000-000000000008", qty: 1, itemId: "01000000-0000-4000-8000-000000000011" }],
  },
  {
    id: "01000000-0000-4000-8000-000000000002",
    number: "CL-2612-1002",
    status: "en_transito",
    customerName: "Luis Pérez",
    customerEmail: "luis@example.com",
    customerPhone: "600 111 202",
    addressLine: "Avenida del Puerto 8",
    city: "Valencia",
    postalCode: "46001",
    country: "España",
    notes: "Dejar en portería si no hay nadie.",
    paymentMethod: "transferencia",
    supplierRef: "BYL-118",
    createdAt: "2026-12-11T16:30:00.000Z",
    items: [
      { productId: "10000000-0000-4000-8000-000000000001", qty: 1, itemId: "01000000-0000-4000-8000-000000000021" },
      { productId: "10000000-0000-4000-8000-000000000002", qty: 2, itemId: "01000000-0000-4000-8000-000000000022" },
    ],
  },
  {
    id: "01000000-0000-4000-8000-000000000003",
    number: "CL-2612-1003",
    status: "pagado",
    customerName: "Marta Díaz",
    customerEmail: "marta@example.com",
    customerPhone: "600 111 203",
    addressLine: "Ribera 4, bajo",
    city: "Bilbao",
    postalCode: "48005",
    country: "España",
    notes: "",
    paymentMethod: "transferencia",
    supplierRef: "",
    createdAt: "2026-12-18T09:15:00.000Z",
    items: [
      { productId: "10000000-0000-4000-8000-000000000005", qty: 1, itemId: "01000000-0000-4000-8000-000000000031" },
      { productId: "10000000-0000-4000-8000-000000000003", qty: 1, itemId: "01000000-0000-4000-8000-000000000032" },
    ],
  },
  {
    id: "01000000-0000-4000-8000-000000000004",
    number: "CL-2612-1004",
    status: "nuevo",
    customerName: "Nora Gil",
    customerEmail: "nora@example.com",
    customerPhone: "",
    addressLine: "Plaza del Pilar 2",
    city: "Zaragoza",
    postalCode: "50003",
    country: "España",
    notes: "Es un regalo, sin factura dentro del paquete.",
    paymentMethod: "contra_entrega",
    supplierRef: "",
    createdAt: "2026-12-20T08:05:00.000Z",
    items: [
      { productId: "10000000-0000-4000-8000-000000000004", qty: 2, itemId: "01000000-0000-4000-8000-000000000041" },
      { productId: "10000000-0000-4000-8000-000000000006", qty: 1, itemId: "01000000-0000-4000-8000-000000000042" },
    ],
  },
];

export function buildSeedOrders(): Order[] {
  return samples.map((sample) => {
    const priced = quote(
      seedProducts,
      sample.items.map((item) => ({ productId: item.productId, qty: item.qty })),
      undefined,
      { checkStock: false },
    );
    return {
      id: sample.id,
      number: sample.number,
      status: sample.status,
      customerName: sample.customerName,
      customerEmail: sample.customerEmail,
      customerPhone: sample.customerPhone,
      addressLine: sample.addressLine,
      city: sample.city,
      postalCode: sample.postalCode,
      country: sample.country,
      notes: sample.notes,
      paymentMethod: sample.paymentMethod,
      paymentRef: "",
      shippingMethod: "envio",
      shippingZone: "peninsula",
      couponCode: "",
      discountCents: priced.discountCents,
      returnRequest: null,
      trackingNumber: "",
      trackingUrl: "",
      trackingCarrier: "",
      supplierSentAt: null,
      supplierRef: sample.supplierRef,
      createdAt: sample.createdAt,
      subtotalCents: priced.subtotalCents,
      shippingCents: priced.shippingCents,
      totalCents: priced.totalCents,
      costCents: priced.costCents,
      items: priced.lines.map((line) => {
        const source = sample.items.find((item) => item.productId === line.product.id);
        return {
          id: source?.itemId ?? line.product.id,
          productId: line.product.id,
          variantId: null,
          variantLabel: "",
          supplierId: line.product.supplierId,
          name: line.product.name,
          supplierSku: line.product.supplierSku,
          qty: line.qty,
          unitPriceCents: line.product.priceCents,
          unitCostCents: line.product.costCents,
        };
      }),
    };
  });
}

export type DemoSettings = {
  shipping: ShippingConfig;
  cardEnabled: boolean;
  theme?: ThemeConfig;
};

export type DemoDb = {
  version: number;
  products: Product[];
  suppliers: Supplier[];
  orders: Order[];
  coupons: Coupon[];
  settings: DemoSettings;
  /** Historial de estados de los pedidos (se crea al primer cambio). */
  orderEvents?: OrderEvent[];
  /** Facturas emitidas (la numeración se deduce de ellas, sin huecos). */
  invoices?: Invoice[];
  /** Registros de facturación encadenados (uno por factura emitida). */
  invoiceRecords?: InvoiceRecord[];
};

export const seedCoupons: Coupon[] = [
  {
    id: "30000000-0000-4000-8000-000000000001",
    code: "BIENVENIDA10",
    kind: "percent",
    value: 10,
    minSubtotalCents: 2000,
    expiresAt: null,
    maxUses: null,
    usedCount: 0,
    active: true,
    createdAt: "2026-11-02T09:00:00.000Z",
  },
];

export function defaultDemoSettings(): DemoSettings {
  return { shipping: defaultShippingConfig(), cardEnabled: false };
}

export function freshDb(seed: SeedMode = "ejemplo"): DemoDb {
  if (seed === "vacia") {
    return {
      version: DEMO_VERSION,
      products: [],
      suppliers: [],
      orders: [],
      coupons: [],
      settings: defaultDemoSettings(),
    };
  }
  return {
    version: DEMO_VERSION,
    products: structuredClone(seedProducts),
    suppliers: structuredClone(seedSuppliers),
    orders: buildSeedOrders(),
    coupons: structuredClone(seedCoupons),
    settings: defaultDemoSettings(),
  };
}
