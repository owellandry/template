import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { qrModules, qrSvg } from "@/domain/invoice/qr";
import {
  amountText,
  computeRecordHash,
  expeditionDate,
  hashPayload,
  qrUrl,
  sealRecord,
  sha256Hex,
  verifyChain,
  zonedTimestamp,
  type InvoiceRecordInput,
} from "@/domain/invoice/verifactu";

const base: Omit<InvoiceRecordInput, "previousHash"> = {
  issuerTaxId: "B12345678",
  invoiceNumber: "F2026-0001",
  issueDate: "20-12-2026",
  invoiceType: "F2",
  vatTotalCents: 1734,
  grossTotalCents: 10000,
  generatedAt: "2026-12-20T10:30:00+01:00",
};

describe("verifactu: huella encadenada", () => {
  it("SHA-256 con vectores conocidos", async () => {
    assert.equal(await sha256Hex(""), "E3B0C44298FC1C149AFBF4C8996FB92427AE41E4649B934CA495991B7852B855");
    assert.equal(await sha256Hex("abc"), "BA7816BF8F01CFEA414140DE5DAE2223B00361A396177A9CB410FF61F20015AD");
  });

  it("la cadena de entrada lleva los campos en el orden de la especificación", () => {
    assert.equal(
      hashPayload({ ...base, previousHash: "" }),
      "IDEmisorFactura=B12345678&NumSerieFactura=F2026-0001&FechaExpedicionFactura=20-12-2026&TipoFactura=F2&CuotaTotal=17.34&ImporteTotal=100.00&Huella=&FechaHoraHusoGenRegistro=2026-12-20T10:30:00+01:00",
    );
  });

  it("vector fijo del primer registro", async () => {
    // Calculado aparte con node:crypto sobre la cadena del test anterior.
    assert.equal(
      await computeRecordHash({ ...base, previousHash: "" }),
      "EEE79CC6A54FF9BF4D0580FF893928D3FF6BF72A6EE67DC62B936E6200B81264",
    );
  });

  it("encadena cada registro con la huella del anterior", async () => {
    const first = await sealRecord(base, null, { id: "r1", invoiceId: "i1" });
    const second = await sealRecord({ ...base, invoiceNumber: "F2026-0002", generatedAt: "2026-12-20T11:00:00+01:00" }, first, {
      id: "r2",
      invoiceId: "i2",
    });
    assert.equal(first.seq, 1);
    assert.equal(first.previousHash, "");
    assert.equal(second.seq, 2);
    assert.equal(second.previousHash, first.hash);
    assert.notEqual(second.hash, first.hash);
    assert.equal(await verifyChain([second, first]), null);
  });

  it("detecta un registro alterado, un enlace roto y un hueco", async () => {
    const first = await sealRecord(base, null, { id: "r1", invoiceId: "i1" });
    const second = await sealRecord({ ...base, invoiceNumber: "F2026-0002" }, first, { id: "r2", invoiceId: "i2" });
    const third = await sealRecord({ ...base, invoiceNumber: "F2026-0003" }, second, { id: "r3", invoiceId: "i3" });
    assert.deepEqual(await verifyChain([first, { ...second, grossTotalCents: 1 }, third]), { seq: 2, reason: "huella" });
    assert.deepEqual(await verifyChain([first, second, { ...third, previousHash: "00" }]), { seq: 3, reason: "enlace" });
    assert.deepEqual(await verifyChain([first, third]), { seq: 3, reason: "secuencia" });
  });

  it("importes, fecha y hora en la zona de la tienda", () => {
    assert.equal(amountText(5), "0.05");
    assert.equal(amountText(123456), "1234.56");
    assert.equal(amountText(-250), "-2.50");
    assert.throws(() => amountText(1.5));
    assert.equal(expeditionDate("2026-12-20T23:30:00Z"), "21-12-2026");
    assert.equal(zonedTimestamp("2026-12-20T09:30:00Z"), "2026-12-20T10:30:00+01:00");
    assert.equal(zonedTimestamp("2026-07-01T09:30:00Z"), "2026-07-01T11:30:00+02:00");
  });
});

describe("verifactu: QR", () => {
  it("URL de cotejo con los cuatro parámetros", () => {
    const url = qrUrl(base);
    assert.equal(
      url,
      "https://www2.agenciatributaria.gob.es/wlpl/TIKE-CONT/ValidarQR?nif=B12345678&numserie=F2026-0001&fecha=20-12-2026&importe=100.00",
    );
    assert.match(qrUrl(base, { test: true }), /^https:\/\/prewww2\.aeat\.es\//);
  });

  it("genera una matriz cuadrada con los patrones de posición y un SVG", () => {
    const modules = qrModules(qrUrl(base));
    assert.ok(modules.length >= 21);
    assert.ok(modules.every((row) => row.length === modules.length));
    // Esquinas: el patrón de posición empieza con 7 módulos oscuros seguidos.
    assert.ok(modules[0]?.slice(0, 7).every(Boolean));
    const last = modules.length - 7;
    assert.ok(modules[0]?.slice(last).every(Boolean));
    assert.ok(modules[last]?.slice(0, 7).every(Boolean));
    const svg = qrSvg("hola");
    assert.match(svg, /^<svg /);
    assert.match(svg, /<path d="M/);
  });
});
