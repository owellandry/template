import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { aggregateCustomers, ordersOfCustomer, searchCustomers } from "@/domain/order/customers";
import { makeOrder } from "./helpers/orders";

const orders = [
  makeOrder({ id: "1", customerEmail: "Ada@Example.com", customerName: "Ada", totalCents: 1000, createdAt: "2026-12-01T10:00:00Z" }),
  makeOrder({ id: "2", customerEmail: "ada@example.com", customerName: "Ada L.", totalCents: 2500, createdAt: "2026-12-05T10:00:00Z" }),
  makeOrder({ id: "3", customerEmail: "ada@example.com", customerName: "Ada", status: "cancelado", totalCents: 9900, createdAt: "2026-12-06T10:00:00Z" }),
  makeOrder({ id: "4", customerEmail: "bea@example.com", customerName: "Bea", totalCents: 700, createdAt: "2026-12-07T10:00:00Z" }),
];

describe("clientes agregados desde pedidos", () => {
  it("agrupa por correo sin distinguir mayúsculas y suma lo cobrado", () => {
    const customers = aggregateCustomers(orders);
    assert.equal(customers.length, 2);
    const ada = customers.find((customer) => customer.email === "ada@example.com");
    assert.equal(ada?.orderCount, 3);
    assert.equal(ada?.totalSpentCents, 3500);
    assert.equal(ada?.lastOrderAt, "2026-12-06T10:00:00Z");
    assert.equal(ada?.name, "Ada");
  });

  it("ordena por último pedido y busca por nombre o correo", () => {
    const customers = aggregateCustomers(orders);
    assert.deepEqual(customers.map((customer) => customer.email), ["bea@example.com", "ada@example.com"]);
    assert.deepEqual(searchCustomers(customers, "BEA").map((customer) => customer.name), ["Bea"]);
    assert.equal(searchCustomers(customers, "").length, 2);
  });

  it("da el historial de un cliente, de más reciente a más antiguo", () => {
    assert.deepEqual(ordersOfCustomer(orders, "ADA@example.com").map((order) => order.id), ["3", "2", "1"]);
  });
});
