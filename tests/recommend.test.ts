import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { boughtTogether, coPurchaseCounts, type OrderForRecommendation } from "@/domain/catalog/recommend";
import { product } from "./helpers/fixtures";

const order = (status: string, ...ids: string[]): OrderForRecommendation => ({ status, items: ids.map((productId) => ({ productId })) });

describe("se compran juntos", () => {
  const orders = [
    order("entregado", "a", "b", "c"),
    order("pagado", "a", "b"),
    order("nuevo", "a", "d", "d"),
    order("cancelado", "a", "e"),
    order("reembolsado", "a", "e"),
    order("entregado", "b", "c"),
  ];

  it("cuenta cada pedido una vez por pieza y ordena por veces juntas", () => {
    assert.deepEqual(coPurchaseCounts(orders, "a"), [
      { productId: "b", together: 2 },
      { productId: "c", together: 1 },
      { productId: "d", together: 1 },
    ]);
  });

  it("ignora cancelados y reembolsados y devuelve vacío si la pieza no está en pedidos", () => {
    assert.ok(!coPurchaseCounts(orders, "a").some((entry) => entry.productId === "e"));
    assert.deepEqual(coPurchaseCounts(orders, "zzz"), []);
    assert.deepEqual(coPurchaseCounts([], "a"), []);
  });

  it("desempata por id para que el resultado sea estable", () => {
    const tie = coPurchaseCounts([order("pagado", "a", "z", "m")], "a");
    assert.deepEqual(tie.map((entry) => entry.productId), ["m", "z"]);
  });

  it("solo recomienda piezas existentes, activas y no archivadas, con límite", () => {
    const catalog = [
      product({ id: "b" }),
      product({ id: "c", active: false }),
      product({ id: "d", archived: true }),
      product({ id: "f" }),
      product({ id: "g" }),
    ];
    const entries = [
      { productId: "c", together: 9 },
      { productId: "d", together: 8 },
      { productId: "b", together: 7 },
      { productId: "falta", together: 6 },
      { productId: "f", together: 5 },
      { productId: "g", together: 4 },
    ];
    assert.deepEqual(boughtTogether(entries, catalog, "x").map((p) => p.id), ["b", "f", "g"]);
    assert.deepEqual(boughtTogether(entries, catalog, "x", 2).map((p) => p.id), ["b", "f"]);
    assert.deepEqual(boughtTogether(entries, catalog, "b").map((p) => p.id), ["f", "g"]);
  });
});
