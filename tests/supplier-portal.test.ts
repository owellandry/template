import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { portalOrdersFor, stockTargetsOf, validatePortalUpdate } from "@/domain/supplier/supplier-portal";
import type { Order } from "@/domain/order/order";
import { product } from "./helpers/fixtures";

function orderOf(id: string, status: Order["status"], supplierIds: string[]): Order {
  return {
    id,
    number: `CL-${id}`,
    status,
    customerName: "Ada",
    customerEmail: "ada@example.com",
    customerPhone: "600",
    addressLine: "Calle 1",
    city: "León",
    postalCode: "24001",
    country: "España",
    notes: "",
    createdAt: `2026-12-0${id}T10:00:00.000Z`,
    items: supplierIds.map((supplierId, i) => ({
      id: `${id}-${i}`,
      productId: "p",
      variantId: null,
      variantLabel: "",
      supplierId,
      name: `Pieza ${i}`,
      supplierSku: `SKU-${i}`,
      qty: 2,
      unitPriceCents: 1000,
      unitCostCents: 400,
    })),
  } as unknown as Order;
}

describe("portal de proveedor", () => {
  it("valida lo que puede cambiar", () => {
    const ok = { kind: "product", id: "a", stock: 3, costCents: 100, leadDays: 4 } as const;
    assert.deepEqual(validatePortalUpdate(ok), ok);
    assert.throws(() => validatePortalUpdate({ ...ok, stock: -1 }), /stock/);
    assert.throws(() => validatePortalUpdate({ ...ok, costCents: 1.5 }), /coste/);
    assert.throws(() => validatePortalUpdate({ ...ok, leadDays: 0 }), /plazo/);
    assert.throws(() => validatePortalUpdate({ ...ok, kind: "otro" as never }), /Tipo/);
  });

  it("los pedidos solo llevan las líneas del proveedor, sin importes ni correo del cliente", () => {
    const orders = [
      orderOf("1", "pagado", ["A", "B"]),
      orderOf("2", "nuevo", ["A"]),
      orderOf("3", "cancelado", ["A"]),
      orderOf("4", "entregado", ["B"]),
    ];
    const seen = portalOrdersFor(orders, "A");
    assert.deepEqual(seen.map((order) => order.number), ["CL-1"]);
    assert.equal(seen[0]?.items.length, 1);
    const text = JSON.stringify(seen);
    assert.ok(!text.includes("ada@example.com"));
    assert.ok(!text.includes("unitPriceCents"));
  });

  it("los destinos de stock separan piezas y variantes y excluyen otros proveedores y archivadas", () => {
    const withVariants = product({
      id: "p2",
      supplierSku: "BL-CAMISA",
      variants: [{ id: "v1", size: "M", color: "Azul", supplierSku: "BL-CAMISA-M", costCents: 1, priceCents: 2, stock: 4 }],
    });
    const targets = stockTargetsOf(
      [product({ id: "p1" }), withVariants, product({ id: "p3", supplierId: "otro" }), product({ id: "p4", archived: true })],
      product().supplierId,
    );
    assert.deepEqual(targets.map((t) => `${t.kind}:${t.id}`), ["product:p1", "variant:v1"]);
    assert.equal(targets[1]?.label, "M · Azul");
  });
});
