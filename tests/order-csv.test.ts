import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { CSV_BOM, csvField, csvMoney, ordersToCsv } from "@/domain/order/order-csv";
import { makeOrder } from "./helpers/orders";

describe("exportar pedidos a CSV", () => {
  it("escapa comillas, separador y saltos de línea", () => {
    assert.equal(csvField("simple"), "simple");
    assert.equal(csvField("a;b"), '"a;b"');
    assert.equal(csvField('dice "hola"'), '"dice ""hola"""');
    assert.equal(csvField("línea 1\nlínea 2"), '"línea 1\nlínea 2"');
    assert.equal(csvField(42), "42");
  });

  it("neutraliza fórmulas de hoja de cálculo", () => {
    assert.equal(csvField("=HYPERLINK(1)"), "'=HYPERLINK(1)");
    assert.equal(csvField("+34600"), "'+34600");
    assert.equal(csvField("@usuario"), "'@usuario");
  });

  it("formatea importes con coma decimal", () => {
    assert.equal(csvMoney(0), "0,00");
    assert.equal(csvMoney(1234), "12,34");
    assert.equal(csvMoney(5), "0,05");
    assert.equal(csvMoney(-250), "-2,50");
  });

  it("lleva BOM, separador ; y saltos CRLF", () => {
    const csv = ordersToCsv([
      makeOrder({ customerName: 'Ana "la ; rápida"', notes: "x" }),
      makeOrder({ id: "o-2", number: "CL-2612-1002" }),
    ]);
    assert.ok(csv.startsWith(`${CSV_BOM}Número;Fecha;Estado;`));
    const lines = csv.slice(1).split("\r\n");
    assert.equal(lines.length, 4);
    assert.equal(lines[3], "");
    assert.ok(lines[1]?.includes('"Ana ""la ; rápida"""'));
    assert.ok(lines[1]?.includes(";24,90;"));
    assert.equal(lines[0]?.split(";").length, lines[2]?.split(";").length);
  });
});
