import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { Window } from "happy-dom";
import { parsePublicConfig, sanitizeAnalyticsToken } from "@/domain/analytics/analytics";
import { fetchPublicConfig, startAnalytics } from "@/infrastructure/analytics/cloudflare-analytics";
import { handleRequest } from "../worker/index";
import { makeDeps, request } from "./helpers/worker-fakes";

const TOKEN = "0123456789abcdef0123456789abcdef";
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
const tick = () => new Promise((resolve) => setTimeout(resolve, 0));

function setup(options: { consent: boolean; body?: unknown }) {
  const doc = new Window().document as unknown as Document;
  const state = { consent: options.consent, listeners: new Set<() => void>(), fetches: 0 };
  const stop = startAnalytics({
    doc,
    consent: () => state.consent,
    subscribe: (listener) => {
      state.listeners.add(listener);
      return () => state.listeners.delete(listener);
    },
    fetcher: async () => {
      state.fetches += 1;
      return json(options.body ?? { analyticsToken: TOKEN });
    },
  });
  const change = (consent: boolean) => {
    state.consent = consent;
    for (const listener of state.listeners) listener();
  };
  return { doc, state, stop, change };
}

describe("analítica: configuración pública", () => {
  it("valida el token (solo hexadecimal)", () => {
    assert.equal(sanitizeAnalyticsToken(TOKEN), TOKEN);
    assert.equal(sanitizeAnalyticsToken('"><script>'), null);
    assert.equal(sanitizeAnalyticsToken(undefined), null);
    assert.deepEqual(parsePublicConfig(null), { analyticsToken: null });
  });

  it("el Worker publica el token o null, nunca algo inválido", async () => {
    const on = await handleRequest(request("/api/public-config"), { CF_ANALYTICS_TOKEN: TOKEN }, makeDeps());
    assert.deepEqual(await on.json(), { analyticsToken: TOKEN });
    const off = await handleRequest(request("/api/public-config"), {}, makeDeps());
    assert.deepEqual(await off.json(), { analyticsToken: null });
    const bad = await handleRequest(request("/api/public-config"), { CF_ANALYTICS_TOKEN: "x y" }, makeDeps());
    assert.deepEqual(await bad.json(), { analyticsToken: null });
  });

  it("fetchPublicConfig tolera errores de red y respuestas malas", async () => {
    assert.deepEqual(await fetchPublicConfig(async () => json({}, 500)), { analyticsToken: null });
    assert.deepEqual(
      await fetchPublicConfig(async () => {
        throw new Error("sin red");
      }),
      { analyticsToken: null },
    );
    assert.deepEqual(await fetchPublicConfig(async () => json({ analyticsToken: TOKEN })), { analyticsToken: TOKEN });
  });
});

describe("analítica: carga con consentimiento", () => {
  it("sin consentimiento no pide la configuración ni carga el script", async () => {
    const { doc, state } = setup({ consent: false });
    await tick();
    assert.equal(state.fetches, 0);
    assert.equal(doc.getElementById("cf-web-analytics"), null);
  });

  it("al aceptar carga el script con el token; al revocar lo quita", async () => {
    const { doc, state, change } = setup({ consent: false });
    change(true);
    await tick();
    const script = doc.getElementById("cf-web-analytics");
    assert.ok(script);
    assert.equal(script.getAttribute("src"), "https://static.cloudflareinsights.com/beacon.min.js");
    assert.deepEqual(JSON.parse(script.getAttribute("data-cf-beacon") ?? ""), { token: TOKEN });
    change(true);
    assert.equal(doc.querySelectorAll("#cf-web-analytics").length, 1);
    change(false);
    assert.equal(doc.getElementById("cf-web-analytics"), null);
    change(true);
    assert.ok(doc.getElementById("cf-web-analytics"));
    assert.equal(state.fetches, 1);
  });

  it("con consentimiento desde el inicio carga, y stop lo limpia", async () => {
    const { doc, stop } = setup({ consent: true });
    await tick();
    assert.ok(doc.getElementById("cf-web-analytics"));
    stop();
    assert.equal(doc.getElementById("cf-web-analytics"), null);
  });

  it("sin token en el Worker no se añade nada", async () => {
    const { doc } = setup({ consent: true, body: { analyticsToken: null } });
    await tick();
    assert.equal(doc.getElementById("cf-web-analytics"), null);
  });
});
