import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  type ItemRow,
  type OrderRow,
  type ProductRow,
  type SupplierRow,
  toItem,
  toOrder,
  toProduct,
  toProductRow,
  toPublicOrder,
  toSupplier,
} from "@/infrastructure/supabase/supabase-rows";

const productRow: ProductRow = {
  id: "p1",
  supplier_id: "s1",
  name: "Taza",
  slug: "taza",
  description: "Una taza de barro.",
  category: "Hogar",
  image_url: "https://x.test/a.png",
  images: ["https://x.test/a.png"],
  stock: null,
  motif: "cup",
  swatch: "#aabbcc",
  supplier_sku: "SKU-1",
  cost_cents: 500,
  price_cents: 1500,
  lead_days: 4,
  supplier_stock: "bajo",
  active: true,
  featured: false,
  archived: false,
  created_at: "2026-12-01T00:00:00Z",
};

const itemRow: ItemRow = {
  id: "i1",
  product_id: "p1",
  supplier_id: "s1",
  name: "Taza",
  supplier_sku: "SKU-1",
  qty: 2,
  unit_price_cents: 1500,
  unit_cost_cents: 500,
};

const orderRow: OrderRow = {
  id: "o1",
  number: "CL-2612-1001",
  status: "pagado",
  customer_name: "Ada",
  customer_email: "ada@example.com",
  customer_phone: "600",
  address_line: "Calle 1",
  city: "León",
  postal_code: "24001",
  country: "España",
  notes: "nota",
  payment_method: "transferencia",
  subtotal_cents: 3000,
  shipping_cents: 490,
  total_cents: 3490,
  cost_cents: 1000,
  supplier_ref: "REF",
  created_at: "2026-12-02T00:00:00Z",
  order_items: [itemRow],
};

describe("mapeadores de Supabase", () => {
  it("toProduct pasa de snake_case a camelCase", () => {
    const product = toProduct(productRow);
    assert.equal(product.supplierId, "s1");
    assert.equal(product.priceCents, 1500);
    assert.equal(product.supplierStock, "bajo");
    assert.equal(product.createdAt, "2026-12-01T00:00:00Z");
  });

  it("toProduct convierte image_url nulo en cadena vacía", () => {
    const row = { ...productRow, image_url: null } as unknown as ProductRow;
    assert.equal(toProduct(row).imageUrl, "");
  });

  it("toProductRow es la inversa de toProduct", () => {
    assert.deepEqual(toProductRow(toProduct(productRow)), productRow);
  });

  it("toSupplier mapea y limpia notas nulas", () => {
    const row: SupplierRow = {
      id: "s1",
      name: "Taller",
      contact_email: "t@x.test",
      country: "España",
      lead_days: 3,
      notes: null as unknown as string,
      active: false,
      created_at: "2026-11-01T00:00:00Z",
    };
    const supplier = toSupplier(row);
    assert.equal(supplier.contactEmail, "t@x.test");
    assert.equal(supplier.leadDays, 3);
    assert.equal(supplier.notes, "");
    assert.equal(supplier.active, false);
  });

  it("toItem mapea los precios unitarios", () => {
    const item = toItem(itemRow);
    assert.equal(item.unitPriceCents, 1500);
    assert.equal(item.unitCostCents, 500);
    assert.equal(item.supplierSku, "SKU-1");
  });

  it("toOrder mapea el pedido y sus líneas", () => {
    const order = toOrder(orderRow);
    assert.equal(order.number, "CL-2612-1001");
    assert.equal(order.customerEmail, "ada@example.com");
    assert.equal(order.totalCents, 3490);
    assert.equal(order.supplierRef, "REF");
    assert.equal(order.items.length, 1);
    assert.equal(order.items[0].qty, 2);
  });

  it("toOrder admite `items` en vez de `order_items` y valores nulos", () => {
    const row = {
      ...orderRow,
      order_items: undefined,
      items: [itemRow],
      customer_phone: null,
      notes: null,
      supplier_ref: null,
    } as unknown as OrderRow;
    const order = toOrder(row);
    assert.equal(order.items.length, 1);
    assert.equal(order.customerPhone, "");
    assert.equal(order.notes, "");
    assert.equal(order.supplierRef, "");
  });

  it("toOrder sin líneas devuelve lista vacía", () => {
    assert.deepEqual(toOrder({ ...orderRow, order_items: undefined }).items, []);
  });

  it("toPublicOrder no expone datos de contacto", () => {
    const pub = toPublicOrder({
      number: "CL-1",
      status: "nuevo",
      created_at: "2026-12-01T00:00:00Z",
      total_cents: 100,
      customer_name: "Ada",
      city: "León",
      items: [{ name: "Taza", qty: 1 }],
    });
    assert.equal(pub.totalCents, 100);
    assert.deepEqual(pub.items, [{ name: "Taza", qty: 1 }]);
    assert.ok(!("customerEmail" in pub));
  });

  it("toPublicOrder tolera items nulos", () => {
    const pub = toPublicOrder({
      number: "CL-1",
      status: "nuevo",
      created_at: "x",
      total_cents: 1,
      customer_name: "A",
      city: "B",
      items: null as unknown as [],
    });
    assert.deepEqual(pub.items, []);
  });
});
