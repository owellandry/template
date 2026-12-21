import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { parseSignatureHeader, verifyStripeSignature } from "../worker/stripe";

const SECRET = "whsec_test_secret";
const T = 1_700_000_000;
const BODY = '{"id":"evt_1"}';
// Calculado fuera del código bajo prueba: HMAC-SHA256("1700000000." + cuerpo) con la clave anterior.
const VECTOR = "248a374f50f943a28b0f6ab50faf9a7e7e29b710fa26df9fb1618b9bf8ea9c9a";

describe("stripe: firma del webhook", () => {
  it("acepta el vector conocido", async () => {
    assert.equal(await verifyStripeSignature(BODY, `t=${T},v1=${VECTOR}`, SECRET, T), true);
  });

  it("rechaza cuerpo alterado, secreto distinto, cabecera rota o ausente", async () => {
    const header = `t=${T},v1=${VECTOR}`;
    assert.equal(await verifyStripeSignature(`${BODY} `, header, SECRET, T), false);
    assert.equal(await verifyStripeSignature(BODY, header, "otro", T), false);
    assert.equal(await verifyStripeSignature(BODY, "basura", SECRET, T), false);
    assert.equal(await verifyStripeSignature(BODY, null, SECRET, T), false);
    assert.equal(await verifyStripeSignature(BODY, `t=${T},v1=00`, SECRET, T), false);
  });

  it("aplica la tolerancia de tiempo (anti repetición)", async () => {
    const header = `t=${T},v1=${VECTOR}`;
    assert.equal(await verifyStripeSignature(BODY, header, SECRET, T + 299), true);
    assert.equal(await verifyStripeSignature(BODY, header, SECRET, T + 301), false);
    assert.equal(await verifyStripeSignature(BODY, header, SECRET, T - 301), false);
  });

  it("acepta varias firmas v1 (rotación de secretos)", async () => {
    assert.equal(await verifyStripeSignature(BODY, `t=${T},v1=${"0".repeat(64)},v1=${VECTOR}`, SECRET, T), true);
    assert.deepEqual(parseSignatureHeader(`t=5,v1=a,v1=b`), { timestamp: 5, signatures: ["a", "b"] });
  });
});
