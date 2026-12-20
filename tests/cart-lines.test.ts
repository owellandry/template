import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { addLine, lineKey, setLineQty } from "@/domain/cart/cart";

describe("líneas de la cesta", () => {
  it("la misma pieza con otra variante es otra línea", () => {
    let cart = addLine([], { productId: "a", variantId: "m", qty: 1 });
    cart = addLine(cart, { productId: "a", variantId: "l", qty: 1 });
    assert.equal(cart.length, 2);
    assert.notEqual(lineKey(cart[0]), lineKey(cart[1]));
  });

  it("suma la cantidad de la misma línea y respeta el máximo", () => {
    let cart = addLine([], { productId: "a", qty: 2 });
    cart = addLine(cart, { productId: "a", qty: 2 });
    assert.equal(cart[0].qty, 4);
    cart = addLine(cart, { productId: "a", qty: 10 }, 5);
    assert.equal(cart[0].qty, 5);
  });

  it("cambia y quita una línea concreta", () => {
    let cart = addLine([], { productId: "a", variantId: "m", qty: 1 });
    cart = addLine(cart, { productId: "a", variantId: "l", qty: 1 });
    cart = setLineQty(cart, { productId: "a", variantId: "l" }, 3);
    assert.equal(cart.find((line) => line.variantId === "l")?.qty, 3);
    assert.equal(cart.find((line) => line.variantId === "m")?.qty, 1);
    cart = setLineQty(cart, { productId: "a", variantId: "m" }, 0);
    assert.equal(cart.length, 1);
  });

  it("sin variante, null y undefined son lo mismo", () => {
    const cart = addLine([{ productId: "a", qty: 1 }], { productId: "a", variantId: null, qty: 1 });
    assert.equal(cart.length, 1);
    assert.equal(cart[0].qty, 2);
  });
});
