import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { sortLabels } from "@/domain/catalog/search";
import { returnReasons } from "@/domain/order/returns";
import { setLocale, t } from "@/ui/i18n/i18n";
import { es } from "@/ui/i18n/es";
import { statusMeta } from "@/ui/labels";
import { leadLabel, paymentName, piecesLabel, returnReasonLabel, sortLabel, statusHint, statusLabel } from "@/ui/i18n/store-labels";
import type { OrderStatus } from "@/domain/order/order";

describe("etiquetas de la tienda por el diccionario", () => {
  it("estados, pagos, motivos y orden dicen lo mismo que las etiquetas del panel", () => {
    for (const status of Object.keys(statusMeta) as OrderStatus[]) {
      assert.equal(statusLabel(status), statusMeta[status].label);
      assert.equal(statusHint(status), statusMeta[status].hint);
    }
    assert.equal(paymentName("contra_entrega"), "Contra entrega");
    for (const reason of Object.keys(returnReasons) as Array<keyof typeof returnReasons>) {
      assert.equal(returnReasonLabel(reason), returnReasons[reason]);
    }
    for (const key of Object.keys(sortLabels) as Array<keyof typeof sortLabels>) assert.equal(sortLabel(key), sortLabels[key]);
  });

  it("singular y plural", () => {
    assert.equal(leadLabel(1), "Llega en 1 día");
    assert.equal(leadLabel(5), "Llega en unos 5 días");
    assert.equal(piecesLabel(1), "1 pieza");
    assert.equal(piecesLabel(7), "7 piezas");
  });

  it("el diccionario no tiene textos vacíos y las claves con parámetros los usan", () => {
    for (const [key, value] of Object.entries(es)) assert.ok(value.trim().length > 0, `vacío: ${key}`);
    assert.equal(t("account.hello", { name: "Ada" }), "Hola, Ada.");
    assert.equal(setLocale("xx"), false);
  });
});
