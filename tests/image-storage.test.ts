import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { MAX_DEMO_IMAGE_BYTES, extensionFor, imageFileProblem, moveItem } from "@/domain/image/image";
import { createDemoImageStorage } from "@/infrastructure/demo/demo-image-storage";
import { safeImage } from "@/domain/shared/text";

const png = new Blob([new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10])], { type: "image/png" });

describe("subida de imágenes", () => {
  it("valida tipo y tamaño", () => {
    assert.equal(imageFileProblem({ type: "image/png", size: 100 }, 1000), null);
    assert.match(imageFileProblem({ type: "application/pdf", size: 100 }, 1000) ?? "", /PNG, JPG/);
    assert.match(imageFileProblem({ type: "image/png", size: 0 }, 1000) ?? "", /vacío/);
    assert.match(imageFileProblem({ type: "image/png", size: 5000 }, 1000) ?? "", /pesa demasiado/);
  });

  it("elige la extensión", () => {
    assert.equal(extensionFor("image/png"), "png");
    assert.equal(extensionFor("image/jpeg"), "jpg");
    assert.equal(extensionFor("image/webp"), "webp");
  });

  it("el modo demo devuelve una data URL que la tienda acepta", async () => {
    const url = await createDemoImageStorage().upload(png);
    assert.match(url, /^data:image\/png;base64,/);
    assert.equal(safeImage(url), url);
    assert.equal(atob(url.split(",")[1]).charCodeAt(1), 80);
  });

  it("el modo demo respeta el límite de tamaño", async () => {
    const big = new Blob([new Uint8Array(MAX_DEMO_IMAGE_BYTES + 1)], { type: "image/jpeg" });
    await assert.rejects(createDemoImageStorage().upload(big), /pesa demasiado/);
    await assert.rejects(createDemoImageStorage().upload(new Blob(["hola"], { type: "text/plain" })), /PNG, JPG/);
  });

  it("ordena las fotos", () => {
    assert.deepEqual(moveItem(["a", "b", "c"], 2, -1), ["a", "c", "b"]);
    assert.deepEqual(moveItem(["a", "b", "c"], 0, -1), ["a", "b", "c"]);
    assert.deepEqual(moveItem(["a", "b", "c"], 2, 1), ["a", "b", "c"]);
  });
});
