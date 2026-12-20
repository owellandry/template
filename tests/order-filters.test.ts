import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  canBulkChange,
  filterOrders,
  orderFiltersToParams,
  parseOrderFilters,
} from "@/domain/order/order-filters";
import { makeOrder } from "./helpers/orders";

const orders = [
  makeOrder({ id: "a", number: "CL-1", customerName: "Álvaro Ruiz", customerEmail: "alvaro@x.es", createdAt: "2026-12-01T12:00:00" }),
  makeOrder({ id: "b", number: "CL-2", status: "nuevo", customerName: "Bea", customerEmail: "bea@y.es", createdAt: "2026-12-10T12:00:00" }),
  makeOrder({ id: "c", number: "CL-3", status: "cancelado", createdAt: "2026-12-15T12:00:00" }),
];

describe("filtros de pedidos", () => {
  it("busca por número, nombre y correo sin tildes", () => {
    const ids = (query: string) => filterOrders(orders, { query, status: "todos", from: "", to: "" }).map((o) => o.id);
    assert.deepEqual(ids("cl-2"), ["b"]);
    assert.deepEqual(ids("alvaro"), ["a"]);
    assert.deepEqual(ids("@y.es"), ["b"]);
  });

  it("filtra por estado y por rango de fechas inclusivo", () => {
    assert.deepEqual(filterOrders(orders, { query: "", status: "nuevo", from: "", to: "" }).map((o) => o.id), ["b"]);
    const range = filterOrders(orders, { query: "", status: "todos", from: "2026-12-10", to: "2026-12-15" });
    assert.deepEqual(range.map((o) => o.id), ["b", "c"]);
  });

  it("guarda y lee los filtros en la URL, ignorando lo inválido", () => {
    const filters = { query: "ada", status: "pagado" as const, from: "2026-12-01", to: "2026-12-31" };
    const params = orderFiltersToParams(filters);
    assert.equal(params.toString(), "q=ada&estado=pagado&desde=2026-12-01&hasta=2026-12-31");
    assert.deepEqual(parseOrderFilters(params), filters);
    assert.deepEqual(parseOrderFilters(new URLSearchParams("estado=raro&desde=ayer")), { query: "", status: "todos", from: "", to: "" });
    assert.equal(orderFiltersToParams({ query: "", status: "todos", from: "", to: "" }).toString(), "");
  });

  it("un lote solo avanza pedidos abiertos o los cancela", () => {
    assert.equal(canBulkChange(makeOrder({ status: "pagado" }), "en_transito"), true);
    assert.equal(canBulkChange(makeOrder({ status: "en_transito" }), "pagado"), false);
    assert.equal(canBulkChange(makeOrder({ status: "cancelado" }), "pagado"), false);
    assert.equal(canBulkChange(makeOrder({ status: "entregado" }), "cancelado"), false);
    assert.equal(canBulkChange(makeOrder({ status: "nuevo" }), "cancelado"), true);
    assert.equal(canBulkChange(makeOrder({ status: "pagado" }), "pagado"), false);
  });
});
