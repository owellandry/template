import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { ImageStorage } from "@/application/ports/image-storage";
import { createImageStorageWithR2 } from "@/infrastructure/images/worker-image-storage";
import { safeImage } from "@/domain/shared/text";

const png = new Blob([new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10])], { type: "image/png" });

function fallbackStorage() {
  const calls: number[] = [];
  const storage: ImageStorage = {
    async upload() {
      calls.push(1);
      return "https://supabase.example/storage/a.png";
    },
  };
  return { storage, calls };
}

function respond(status: number, body: unknown): typeof fetch {
  return (async () =>
    new Response(typeof body === "string" ? body : JSON.stringify(body), {
      status,
      headers: { "content-type": "application/json" },
    })) as unknown as typeof fetch;
}

describe("subida de imágenes: R2 con respaldo en Supabase Storage", () => {
  it("sube a R2 con el JWT del admin y devuelve una URL absoluta que la tienda acepta", async () => {
    const { storage, calls } = fallbackStorage();
    const seen: Array<{ url: string; auth: string | null; type: string | null }> = [];
    const fetchImpl = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const headers = new Headers(init?.headers);
      seen.push({ url: String(input), auth: headers.get("authorization"), type: headers.get("content-type") });
      return new Response(JSON.stringify({ key: "abc.png", url: "/images/abc.png" }), { status: 201, headers: { "content-type": "application/json" } });
    }) as typeof fetch;
    const images = createImageStorageWithR2(storage, { getToken: async () => "jwt", fetchImpl, origin: "https://tienda.example" });
    const url = await images.upload(png);
    assert.equal(url, "https://tienda.example/images/abc.png");
    assert.equal(safeImage(url), url);
    assert.deepEqual(seen[0], { url: "/api/images", auth: "Bearer jwt", type: "image/png" });
    assert.equal(calls.length, 0);
  });

  it("si R2 no está activado cae a Supabase y no vuelve a probar", async () => {
    const { storage, calls } = fallbackStorage();
    let attempts = 0;
    const fetchImpl = (async () => {
      attempts += 1;
      return new Response(JSON.stringify({ error: "off", code: "images_disabled" }), { status: 503, headers: { "content-type": "application/json" } });
    }) as typeof fetch;
    const images = createImageStorageWithR2(storage, { getToken: async () => "jwt", fetchImpl });
    assert.match(await images.upload(png), /supabase\.example/);
    assert.match(await images.upload(png), /supabase\.example/);
    assert.equal(attempts, 1);
    assert.equal(calls.length, 2);
  });

  it("cae a Supabase si no hay Worker (red caída, 404, HTML) o no hay sesión", async () => {
    for (const fetchImpl of [
      (async () => {
        throw new Error("sin red");
      }) as unknown as typeof fetch,
      respond(404, "<html>no</html>"),
      respond(200, "<html>spa</html>"),
    ]) {
      const { storage, calls } = fallbackStorage();
      const images = createImageStorageWithR2(storage, { getToken: async () => "jwt", fetchImpl });
      assert.match(await images.upload(png), /supabase\.example/);
      assert.equal(calls.length, 1);
    }
    const { storage, calls } = fallbackStorage();
    await createImageStorageWithR2(storage, { getToken: async () => null, fetchImpl: respond(201, {}) }).upload(png);
    assert.equal(calls.length, 1);
  });

  it("los errores del servidor (sesión, formato, tamaño) llegan al usuario sin usar el respaldo", async () => {
    const { storage, calls } = fallbackStorage();
    const images = createImageStorageWithR2(storage, {
      getToken: async () => "jwt",
      fetchImpl: respond(401, { error: "Solo el administrador puede subir imágenes." }),
    });
    await assert.rejects(() => images.upload(png), /administrador/);
    assert.equal(calls.length, 0);
    await assert.rejects(() => images.upload(new Blob(["x"], { type: "application/pdf" })), /PNG, JPG/);
  });
});
