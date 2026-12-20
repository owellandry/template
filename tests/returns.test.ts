import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it } from "node:test";
import { canRequestReturn, normalizeReturnRequest } from "@/domain/order/returns";
import { demoEnv } from "./helpers/demo-env";
import { installMemoryStorage, uninstallStorage } from "./helpers/memory-storage";

describe("devoluciones: dominio", () => {
  it("solo se devuelve lo entregado", () => {
    assert.equal(canRequestReturn("entregado"), true);
    for (const status of ["nuevo", "pagado", "en_transito", "cancelado", "devolucion"] as const) {
      assert.equal(canRequestReturn(status), false);
    }
  });

  it("valida motivo y comentario", () => {
    assert.throws(() => normalizeReturnRequest({ reason: "nada", comment: "" }), /motivo/);
    assert.throws(() => normalizeReturnRequest({ reason: "otro", comment: "no" }), /brevemente/);
    assert.throws(() => normalizeReturnRequest({ reason: "talla", comment: "x".repeat(501) }), /largo/);
    assert.deepEqual(normalizeReturnRequest({ reason: "talla", comment: "  pequeña " }), {
      reason: "talla",
      comment: "pequeña",
    });
  });
});

describe("devoluciones: repositorio demo", () => {
  let env: ReturnType<typeof demoEnv>;
  beforeEach(() => {
    installMemoryStorage();
    env = demoEnv();
  });
  afterEach(uninstallStorage);

  const delivered = async () => {
    const found = (await env.orders.list()).find((o) => o.status === "entregado");
    if (!found) throw new Error("falta un pedido entregado en la semilla");
    return found;
  };

  it("el cliente pide la devolución y el pedido pasa a devolución", async () => {
    const target = await delivered();
    await env.orders.requestReturn(target.number, target.customerEmail, { reason: "talla", comment: "Pequeña" });
    const after = (await env.orders.list()).find((o) => o.id === target.id);
    assert.equal(after?.status, "devolucion");
    assert.equal(after?.returnRequest?.reason, "talla");
    const tracked = await env.orders.lookup(target.number, target.customerEmail);
    assert.equal(tracked?.returnRequest?.status, "solicitada");
  });

  it("no se pide dos veces ni con otro correo ni sin entregar", async () => {
    const target = await delivered();
    await assert.rejects(
      env.orders.requestReturn(target.number, "otra@example.com", { reason: "talla", comment: "" }),
      /No encuentro/,
    );
    await env.orders.requestReturn(target.number, target.customerEmail, { reason: "talla", comment: "" });
    await assert.rejects(
      env.orders.requestReturn(target.number, target.customerEmail, { reason: "talla", comment: "" }),
      /Ya hay/,
    );
    const pending = (await env.orders.list()).find((o) => o.status === "nuevo");
    assert.ok(pending);
    await assert.rejects(
      env.orders.requestReturn(pending.number, pending.customerEmail, { reason: "talla", comment: "" }),
      /entregado/,
    );
  });

  it("el admin reembolsa o rechaza", async () => {
    const target = await delivered();
    await env.orders.requestReturn(target.number, target.customerEmail, { reason: "defectuoso", comment: "" });
    await env.orders.resolveReturn(target.id, "reembolsar", "  Hecho  ");
    let after = (await env.orders.list()).find((o) => o.id === target.id);
    assert.equal(after?.status, "reembolsado");
    assert.equal(after?.returnRequest?.status, "reembolsada");
    assert.equal(after?.returnRequest?.note, "Hecho");
    await assert.rejects(env.orders.resolveReturn(target.id, "rechazar", ""), /pendiente/);

    const other = (await env.orders.list()).find((o) => o.status === "entregado");
    assert.equal(other, undefined);
    after = undefined;
  });

  it("rechazar devuelve el pedido a entregado", async () => {
    const target = await delivered();
    await env.orders.requestReturn(target.number, target.customerEmail, { reason: "otro", comment: "Cambié de idea" });
    await env.orders.resolveReturn(target.id, "rechazar", "Fuera de plazo");
    const after = (await env.orders.list()).find((o) => o.id === target.id);
    assert.equal(after?.status, "entregado");
    assert.equal(after?.returnRequest?.status, "rechazada");
  });
});
