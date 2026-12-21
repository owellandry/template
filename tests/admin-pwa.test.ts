import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { orderNotification, shouldNotify } from "@/domain/notifications/order-notice";
import { adminManifest, ADMIN_SCOPE } from "@/domain/pwa/admin-manifest";
import type { Env } from "../worker/env";
import { handleRequest } from "../worker/index";
import { FakeKv, makeDeps, request } from "./helpers/worker-fakes";

describe("PWA del panel: manifest", () => {
  it("nombre con la marca, ámbito y arranque en /admin, y el estático coincide", () => {
    const manifest = adminManifest("  Lote Sur ");
    assert.equal(manifest.name, "Panel Lote Sur");
    assert.equal(manifest.scope, ADMIN_SCOPE);
    assert.equal(manifest.start_url, "/admin");
    assert.equal(manifest.display, "standalone");
    assert.ok(manifest.start_url.startsWith(manifest.scope));
    assert.equal(adminManifest("").name, "Panel Casa Lote");
    assert.equal(adminManifest("x".repeat(100)).name.length, "Panel ".length + 40);

    const file = JSON.parse(readFileSync(new URL("../public/admin.webmanifest", import.meta.url), "utf8")) as Record<string, unknown>;
    const generated = adminManifest("Casa Lote");
    assert.equal(file.scope, generated.scope);
    assert.equal(file.start_url, generated.start_url);
    assert.equal(file.name, generated.name);
    assert.deepEqual(file.icons, generated.icons);
  });

  it("el Worker sirve el manifest con el nombre de la marca instalada y un valor por defecto", async () => {
    const kv = new FakeKv();
    const fallback = await handleRequest(request("/api/admin-manifest"), { SETUP_KV: kv } satisfies Env, makeDeps());
    assert.equal(fallback.status, 200);
    assert.match(fallback.headers.get("content-type") ?? "", /manifest\+json/);
    assert.equal(((await fallback.json()) as { name: string }).name, "Panel Casa Lote");
  });
});

describe("PWA del panel: avisos del navegador", () => {
  const notice = (n: number, cents = 2500) => ({ id: `o${n}`, number: `CL-100${n}`, customerName: "Ada", totalCents: cents });

  it("texto de uno y de varios pedidos", () => {
    assert.equal(orderNotification([]), null);
    const one = orderNotification([notice(1)]);
    assert.equal(one?.title, "Pedido nuevo: CL-1001");
    assert.equal(one?.url, "/admin/pedidos/o1");
    assert.match(one?.body ?? "", /Ada/);
    const many = orderNotification([notice(1), notice(2)]);
    assert.equal(many?.title, "2 pedidos nuevos");
    assert.equal(many?.url, "/admin/pedidos");
  });

  it("solo avisa con activación, permiso concedido, app fuera de vista y pedidos nuevos", () => {
    const base = { enabled: true, permission: "granted", visible: false, newCount: 2, previousCount: 1 } as const;
    assert.equal(shouldNotify(base), true);
    assert.equal(shouldNotify({ ...base, enabled: false }), false);
    assert.equal(shouldNotify({ ...base, permission: "default" }), false);
    assert.equal(shouldNotify({ ...base, permission: "denied" }), false);
    assert.equal(shouldNotify({ ...base, permission: "unsupported" }), false);
    assert.equal(shouldNotify({ ...base, visible: true }), false);
    assert.equal(shouldNotify({ ...base, newCount: 1 }), false);
  });
});

describe("service worker: no cachea datos privados", () => {
  type Listener = (event: unknown) => void;
  function load() {
    const listeners = new Map<string, Listener>();
    const self = {
      location: { origin: "https://tienda.example" },
      addEventListener: (type: string, fn: Listener) => listeners.set(type, fn),
      skipWaiting: () => undefined,
      clients: { claim: async () => undefined },
    };
    const caches = { open: async () => ({ match: async () => undefined, put: () => undefined }), keys: async () => [], delete: async () => true };
    new Function("self", "caches", "fetch", readFileSync(new URL("../public/sw.js", import.meta.url), "utf8"))(self, caches, async () => new Response("ok"));
    return listeners.get("fetch") as Listener;
  }
  function handled(url: string, init: { method?: string; headers?: Record<string, string> } = {}): boolean {
    const onFetch = load();
    let responded = false;
    onFetch({
      request: new Request(url, { method: init.method ?? "GET", headers: init.headers }),
      respondWith: () => {
        responded = true;
      },
    });
    return responded;
  }

  it("solo toca /assets/* del mismo origen", () => {
    assert.equal(handled("https://tienda.example/assets/app-abc123.js"), true);
    assert.equal(handled("https://tienda.example/admin"), false);
    assert.equal(handled("https://tienda.example/admin/pedidos"), false);
    assert.equal(handled("https://tienda.example/proveedor"), false);
    assert.equal(handled("https://tienda.example/api/search?q=a"), false);
    assert.equal(handled("https://abc.supabase.co/rest/v1/orders"), false);
    assert.equal(handled("https://tienda.example/assets/app.js", { method: "POST" }), false);
    assert.equal(handled("https://tienda.example/assets/app.js", { headers: { authorization: "Bearer x" } }), false);
  });
});
