import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  changesPayload,
  diffStock,
  feedUrlProblem,
  isSuspiciousDiff,
  parseMoneyCents,
  parseStockCsv,
  type StockTarget,
} from "@/domain/supplier/stock-feed";

const target = (overrides: Partial<StockTarget> = {}): StockTarget => ({
  kind: "product",
  id: "p1",
  productId: "p1",
  productName: "Jarra",
  label: "",
  sku: "BL-JARRA",
  stock: 5,
  costCents: 900,
  leadDays: 5,
  ...overrides,
});

describe("stock-feed: parser CSV", () => {
  it("lee cabecera, BOM, decimales con coma y saltos de Windows", () => {
    const { rows, issues } = parseStockCsv("\uFEFFsku;stock;coste\r\nbl-jarra;12;9,50\r\nBL-TAZA;3;\r\n");
    assert.deepEqual(issues, []);
    assert.deepEqual(rows.map((row) => [row.sku, row.stock, row.costCents]), [
      ["BL-JARRA", 12, 950],
      ["BL-TAZA", 3, null],
    ]);
  });

  it("detecta el separador (coma y tabulador) y las comillas", () => {
    assert.equal(parseStockCsv("sku,stock\nA1,4").rows[0]?.stock, 4);
    assert.equal(parseStockCsv("A1\t4\t1.234,50").rows[0]?.costCents, 123450);
    assert.equal(parseStockCsv('"A;1";7;2').rows[0]?.sku, "A;1");
  });

  it("informa de las filas malas sin parar la lectura", () => {
    const { rows, issues } = parseStockCsv("sku;stock;coste\nA1;-3;1\nA2;x;1\nA3;4;abc\n;5;1\nA5;1;2;9\nA6;;\nA7;2;1\nA7;3;1\nA8;100001;1");
    assert.deepEqual(rows.map((row) => row.sku), ["A7"]);
    assert.equal(issues.length, 8);
    assert.ok(issues.some((issue) => /repetido/.test(issue.message)));
    assert.ok(issues.every((issue) => issue.line > 0));
  });

  it("rechaza archivos vacíos o demasiado grandes y limita las filas", () => {
    assert.equal(parseStockCsv("  \n").issues[0]?.message, "El archivo está vacío.");
    assert.match(parseStockCsv("a".repeat(600 * 1024)).issues[0]?.message ?? "", /supera/);
    const many = Array.from({ length: 5100 }, (_, i) => `S${i};1;1`).join("\n");
    const parsed = parseStockCsv(many);
    assert.equal(parsed.rows.length, 5000);
    assert.equal(parsed.issues.length, 1);
  });

  it("importes en céntimos", () => {
    assert.equal(parseMoneyCents("9,5"), 950);
    assert.equal(parseMoneyCents("1,234.56"), 123456);
    assert.equal(parseMoneyCents("12 €"), 1200);
    assert.equal(parseMoneyCents("9,999"), null);
    assert.equal(parseMoneyCents(""), null);
  });
});

describe("stock-feed: diff", () => {
  const targets = [
    target(),
    target({ id: "v1", kind: "variant", sku: "BL-CAMISA-M", label: "M · Azul", productName: "Camisa", stock: null, costCents: 1500 }),
    target({ id: "p3", sku: "BL-VELA", productName: "Vela", stock: 2 }),
  ];

  it("solo devuelve lo que cambia y cuenta lo igual, lo desconocido y lo que falta", () => {
    const { rows } = parseStockCsv("bl-jarra;5;9\nBL-CAMISA-M;10;16\nZZZ;1;1");
    const diff = diffStock(targets, rows);
    assert.equal(diff.unchanged, 1);
    assert.deepEqual(diff.unknownSkus, ["ZZZ"]);
    assert.equal(diff.missing, 1);
    assert.equal(diff.changes.length, 1);
    assert.deepEqual(
      { ...diff.changes[0] },
      { kind: "variant", id: "v1", sku: "BL-CAMISA-M", name: "Camisa · M · Azul", stockFrom: null, stockTo: 10, costFrom: 1500, costTo: 1600 },
    );
  });

  it("una columna vacía no toca el valor y el payload usa el formato de la RPC", () => {
    const diff = diffStock(targets, parseStockCsv("BL-VELA;;8,00").rows);
    assert.deepEqual(changesPayload(diff.changes), [{ kind: "product", id: "p3", stock: 2, cost_cents: 800 }]);
  });

  it("avisa de feeds sospechosos y valida la URL", () => {
    const many = Array.from({ length: 10 }, (_, i) => target({ id: `p${i}`, sku: `S${i}` }));
    const diff = diffStock(many, parseStockCsv(many.map((t) => `${t.sku};99;9`).join("\n")).rows);
    assert.equal(isSuspiciousDiff(diff, 10), true);
    assert.equal(isSuspiciousDiff({ ...diff, changes: diff.changes.slice(0, 2) }, 10), false);
    assert.equal(isSuspiciousDiff(diff, 3), false);
    assert.equal(feedUrlProblem("https://proveedor.example/feed.csv"), null);
    assert.ok(feedUrlProblem("http://proveedor.example/feed.csv"));
    assert.ok(feedUrlProblem("https://localhost/feed.csv"));
    assert.ok(feedUrlProblem("https://192.168.1.4/feed.csv"));
    assert.ok(feedUrlProblem("nada"));
  });
});
