import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { Env } from "../worker/env";
import { handleRequest } from "../worker/index";
import { detectImageType, imageKey, isImageKey, MAX_IMAGE_BYTES, validateImage } from "../worker/images";
import { fakeFetch, FakeR2, makeDeps, request } from "./helpers/worker-fakes";

const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]);
const JPG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0]);
const WEBP = new Uint8Array([0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50]);
const GIF = new Uint8Array([0x47, 0x49, 0x46, 0x38, 0x39, 0x61]);

describe("imágenes: validación", () => {
  it("detecta el tipo por la firma binaria", () => {
    assert.equal(detectImageType(PNG)?.ext, "png");
    assert.equal(detectImageType(JPG)?.mime, "image/jpeg");
    assert.equal(detectImageType(WEBP)?.ext, "webp");
    assert.equal(detectImageType(GIF)?.ext, "gif");
  });

  it("rechaza SVG, HTML, vacío y demasiado grande", () => {
    const svg = new TextEncoder().encode("<svg xmlns='http://www.w3.org/2000/svg'><script>1</script></svg>");
    assert.equal(validateImage(svg).ok, false);
    assert.equal(validateImage(new TextEncoder().encode("<html>")).ok, false);
    const empty = validateImage(new Uint8Array());
    assert.equal(empty.ok === false && empty.status, 400);
    const big = new Uint8Array(MAX_IMAGE_BYTES + 1);
    big.set(PNG);
    const result = validateImage(big);
    assert.equal(result.ok === false && result.status, 413);
    assert.equal(validateImage(PNG).ok, true);
  });

  it("el nombre lleva el hash del contenido y es estable", async () => {
    const type = detectImageType(PNG);
    assert.ok(type);
    const key = await imageKey(PNG, type);
    assert.match(key, /^products\/[0-9a-f]{32}\.png$/);
    assert.equal(key, await imageKey(PNG, type));
    assert.notEqual(key, await imageKey(new Uint8Array([...PNG, 9]), type));
    assert.equal(isImageKey(key), true);
    assert.equal(isImageKey("products/../secreto.png"), false);
    assert.equal(isImageKey("otra/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa.png"), false);
  });
});

const baseEnv = (images = new FakeR2()): Env & { IMAGES: FakeR2 } => ({
  SUPABASE_URL: "https://abc.supabase.co",
  SUPABASE_ANON_KEY: "anon",
  IMAGES: images,
});

const USER = "aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee";

function authFetch(role: string | null) {
  return fakeFetch((call) => {
    if (call.url.endsWith("/auth/v1/user")) {
      return call.headers.authorization === "Bearer bueno" ? { body: { id: USER } } : { status: 401, body: {} };
    }
    if (call.url.includes("/rest/v1/profiles")) return { body: role ? [{ role }] : [] };
    return undefined;
  });
}

function upload(bytes: Uint8Array, token = "bueno") {
  return request("/api/images", { method: "POST", body: bytes, headers: { authorization: `Bearer ${token}`, "content-type": "image/png" } });
}

describe("imágenes: API sobre R2", () => {
  it("sube la imagen de un admin y la sirve con caché larga", async () => {
    const env = baseEnv();
    const deps = makeDeps({ fetch: authFetch("admin").fetch });
    const response = await handleRequest(upload(PNG), env, deps);
    assert.equal(response.status, 201);
    const { key, url } = (await response.json()) as { key: string; url: string };
    assert.equal(url, `/images/${key}`);
    assert.equal(env.IMAGES.objects.get(key)?.contentType, "image/png");

    const served = await handleRequest(request(url), env, makeDeps());
    assert.equal(served.status, 200);
    assert.equal(served.headers.get("content-type"), "image/png");
    assert.match(served.headers.get("cache-control") ?? "", /max-age=31536000, immutable/);
    assert.deepEqual(new Uint8Array(await served.arrayBuffer()), PNG);

    const cached = await handleRequest(
      request(url, { headers: { "if-none-match": `"${key}"` } }),
      env,
      makeDeps(),
    );
    assert.equal(cached.status, 304);
  });

  it("rechaza a quien no es admin, token falso o sin token", async () => {
    const env = baseEnv();
    const customer = await handleRequest(upload(PNG), env, makeDeps({ fetch: authFetch("customer").fetch }));
    assert.equal(customer.status, 401);
    const noProfile = await handleRequest(upload(PNG), env, makeDeps({ fetch: authFetch(null).fetch }));
    assert.equal(noProfile.status, 401);
    const fake = await handleRequest(upload(PNG, "falso"), env, makeDeps({ fetch: authFetch("admin").fetch }));
    assert.equal(fake.status, 401);
    const none = await handleRequest(request("/api/images", { method: "POST", body: PNG }), env, makeDeps());
    assert.equal(none.status, 401);
    assert.equal(env.IMAGES.objects.size, 0);
  });

  it("valida tipo y tamaño antes de guardar", async () => {
    const env = baseEnv();
    const deps = () => makeDeps({ fetch: authFetch("admin").fetch });
    const svg = await handleRequest(upload(new TextEncoder().encode("<svg/>")), env, deps());
    assert.equal(svg.status, 415);
    const big = new Uint8Array(MAX_IMAGE_BYTES + 1);
    big.set(PNG);
    assert.equal((await handleRequest(upload(big), env, deps())).status, 413);
    assert.equal(env.IMAGES.objects.size, 0);
  });

  it("sin bucket queda desactivado y GET desconocido es 404", async () => {
    const off = await handleRequest(upload(PNG), { SUPABASE_URL: "https://x.supabase.co", SUPABASE_ANON_KEY: "a" }, makeDeps());
    assert.equal(off.status, 503);
    const missing = await handleRequest(request("/images/products/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa.png"), baseEnv(), makeDeps());
    assert.equal(missing.status, 404);
    const traversal = await handleRequest(request("/images/..%2Fsetup"), baseEnv(), makeDeps());
    assert.equal(traversal.status, 404);
  });
});
