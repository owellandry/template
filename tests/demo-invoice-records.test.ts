import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it } from "node:test";
import { applyBrand, brand, defaultBrand } from "@/domain/shared/brand";
import { vatTotalOf, verifyChain } from "@/domain/invoice/verifactu";
import { invoiceLines } from "@/domain/order/invoice";
import { createDemoInvoiceRecordRepository } from "@/infrastructure/demo/demo-invoice-records";
import { installMemoryStorage, uninstallStorage } from "./helpers/memory-storage";
import { demoEnv } from "./helpers/demo-env";

beforeEach(() => {
  installMemoryStorage();
  applyBrand({ taxId: "B12345678" });
});
afterEach(() => {
  applyBrand({ taxId: defaultBrand.taxId });
  uninstallStorage();
});

describe("registro de facturación (demo)", () => {
  it("cada factura emitida sella un registro encadenado e íntegro", async () => {
    const env = demoEnv();
    const [a, b] = (await env.orders.list()).filter((o) => o.status !== "cancelado" && o.status !== "reembolsado");
    assert.ok(a && b);
    const first = await env.orders.issueInvoice(a.id, 2100);
    const again = await env.orders.issueInvoice(a.id, 2100);
    assert.equal(again.id, first.id);
    const second = await env.orders.issueInvoice(b.id, 2100);

    const repo = createDemoInvoiceRecordRepository(env.store);
    const chain = await repo.chain();
    assert.equal(chain.length, 2, "reemitir no duplica el registro");
    assert.equal(chain[0]?.previousHash, "");
    assert.equal(chain[1]?.previousHash, chain[0]?.hash);
    assert.equal(chain[0]?.issuerTaxId, brand.taxId);
    assert.equal(chain[0]?.grossTotalCents, a.totalCents);
    assert.equal(chain[0]?.vatTotalCents, vatTotalOf(invoiceLines(a, 2100).lines));
    assert.equal((await repo.forInvoice(second.id))?.seq, 2);
    assert.equal(await verifyChain(chain), null);

    // El registro no se puede cambiar sin que la verificación lo note.
    const tampered = chain.map((r, i) => (i === 0 ? { ...r, grossTotalCents: r.grossTotalCents + 1 } : r));
    assert.deepEqual(await verifyChain(tampered), { seq: 1, reason: "huella" });
  });

  it("una factura sin registro devuelve null", async () => {
    const env = demoEnv();
    assert.equal(await createDemoInvoiceRecordRepository(env.store).forInvoice("no-existe"), null);
  });
});
