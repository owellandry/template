import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  toCoupon,
  toCouponRow,
  toOrder,
  toProduct,
  toPublicOrder,
  toVariant,
  toVariantRow,
  type CouponRow,
  type OrderRow,
  type ProductRow,
  type ReturnRow,
} from "@/infrastructure/supabase/supabase-rows";

const variantRow = {
  id: "v1",
  product_id: "p1",
  size: "M",
  color: "Azul",
  supplier_sku: "SKU-M",
  cost_cents: 500,
  price_cents: 1500,
  stock: 4,
  position: 1,
};

const productRow: ProductRow = {
  id: "p1",
  supplier_id: "s1",
  name: "Camiseta",
  slug: "camiseta",
  description: "Una camiseta.",
  category: "Textil",
  image_url: "",
  images: ["https://x.test/a.png", "https://x.test/b.png"],
  stock: null,
  motif: "bag",
  swatch: "#aabbcc",
  supplier_sku: "CAMI",
  cost_cents: 500,
  price_cents: 1500,
  lead_days: 4,
  supplier_stock: "disponible",
  active: true,
  featured: false,
  created_at: "2026-12-01T00:00:00Z",
  product_variants: [{ ...variantRow, id: "v2", size: "L", position: 2 }, variantRow],
};

describe("mapeadores de Supabase: Fase 2", () => {
  it("toProduct ordena las variantes y lee las fotos", () => {
    const product = toProduct(productRow);
    assert.deepEqual(product.variants.map((variant) => variant.id), ["v1", "v2"]);
    assert.equal(product.images.length, 2);
    assert.equal(product.stock, null);
  });

  it("toProduct usa image_url si la lista de fotos está vacía (datos antiguos)", () => {
    const product = toProduct({ ...productRow, images: [], image_url: "https://x.test/old.png" });
    assert.deepEqual(product.images, ["https://x.test/old.png"]);
  });

  it("las variantes ida y vuelta", () => {
    const variant = toVariant(variantRow);
    assert.deepEqual(toVariantRow(variant, "p1", 1), variantRow);
  });

  it("los cupones ida y vuelta", () => {
    const row: CouponRow = {
      id: "c1",
      code: "AHORA",
      kind: "fixed",
      value: 500,
      min_subtotal_cents: 2000,
      expires_at: "2027-01-01T00:00:00Z",
      max_uses: 10,
      used_count: 2,
      active: true,
      created_at: "2026-12-01T00:00:00Z",
    };
    assert.equal(toCoupon(row).minSubtotalCents, 2000);
    assert.deepEqual(toCouponRow(toCoupon(row)), row);
  });

  const orderRow: OrderRow = {
    id: "o1",
    number: "CL-2612-1001",
    status: "devolucion",
    customer_name: "Ada",
    customer_email: "ada@example.com",
    customer_phone: "",
    address_line: "Calle 1",
    city: "León",
    postal_code: "24001",
    country: "España",
    notes: "",
    payment_method: "tarjeta",
    payment_ref: "pi_123",
    shipping_method: "recogida",
    shipping_zone: "recogida",
    coupon_code: "AHORA",
    discount_cents: 300,
    subtotal_cents: 3000,
    shipping_cents: 0,
    total_cents: 2700,
    cost_cents: 1000,
    supplier_ref: "",
    created_at: "2026-12-02T00:00:00Z",
    order_items: [
      { id: "i1", product_id: "p1", variant_id: "v1", variant_label: "M · Azul", supplier_id: "s1", name: "Camiseta", supplier_sku: "SKU-M", qty: 2, unit_price_cents: 1500, unit_cost_cents: 500 },
    ],
    order_returns: [
      { id: "r1", reason: "talla", comment: "Pequeña", status: "solicitada", note: "", created_at: "2026-12-05T00:00:00Z", resolved_at: null },
    ],
  };

  it("toOrder lee descuento, envío, pago y devolución", () => {
    const order = toOrder(orderRow);
    assert.equal(order.discountCents, 300);
    assert.equal(order.couponCode, "AHORA");
    assert.equal(order.shippingMethod, "recogida");
    assert.equal(order.paymentRef, "pi_123");
    assert.equal(order.items[0].variantLabel, "M · Azul");
    assert.equal(order.returnRequest?.reason, "talla");
  });

  it("toOrder acepta la devolución como objeto (relación uno a uno) y filas antiguas sin los campos nuevos", () => {
    const [first] = orderRow.order_returns as ReturnRow[];
    const single = toOrder({ ...orderRow, order_returns: first });
    assert.equal(single.returnRequest?.id, "r1");
    const old = toOrder({
      ...orderRow,
      order_returns: undefined,
      payment_ref: undefined,
      shipping_method: undefined,
      coupon_code: undefined,
      discount_cents: undefined,
    });
    assert.equal(old.discountCents, 0);
    assert.equal(old.shippingMethod, "envio");
    assert.equal(old.returnRequest, null);
  });

  it("toPublicOrder incluye la devolución", () => {
    const pub = toPublicOrder({
      number: "CL-1",
      status: "devolucion",
      created_at: "2026-12-02T00:00:00Z",
      total_cents: 100,
      customer_name: "Ada",
      city: "León",
      items: [],
      return_request: { reason: "talla", status: "solicitada", note: "", created_at: "2026-12-05T00:00:00Z" },
    });
    assert.equal(pub.returnRequest?.status, "solicitada");
    assert.equal(toPublicOrder({ ...{ number: "x", status: "nuevo" as const, created_at: "", total_cents: 0, customer_name: "", city: "", items: [] } }).returnRequest, null);
  });
});
