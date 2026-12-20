import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { OrderStatus } from "@/domain/order/order";
import { nextStatus } from "@/domain/order/order-status";

describe("máquina de estados del pedido", () => {
  it("avanza en orden hasta entregado", () => {
    const path: OrderStatus[] = ["nuevo"];
    let current: OrderStatus | null = nextStatus("nuevo");
    while (current) {
      path.push(current);
      current = nextStatus(current);
    }
    assert.deepEqual(path, ["nuevo", "pagado", "al_proveedor", "en_transito", "entregado"]);
  });

  it("no avanza desde entregado", () => {
    assert.equal(nextStatus("entregado"), null);
  });

  it("no avanza desde cancelado", () => {
    assert.equal(nextStatus("cancelado"), null);
  });
});
