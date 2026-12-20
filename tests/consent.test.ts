import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it } from "node:test";
import { clearConsent, hasConsent, readConsent, saveConsent, subscribeConsent } from "@/application/consent/consent-store";
import {
  acceptAll,
  CONSENT_KEY,
  CONSENT_VERSION,
  customConsent,
  parseConsent,
  rejectAll,
} from "@/domain/consent/consent";
import { installMemoryStorage, uninstallStorage } from "./helpers/memory-storage";

describe("consentimiento de cookies", () => {
  let storage: Storage;
  beforeEach(() => {
    storage = installMemoryStorage();
  });
  afterEach(() => uninstallStorage());

  it("sin decisión no hay consentimiento", () => {
    assert.equal(readConsent(), null);
    assert.equal(hasConsent("analytics"), false);
  });

  it("aceptar y rechazar se guardan y se leen", () => {
    saveConsent(acceptAll());
    assert.equal(hasConsent("analytics"), true);
    saveConsent(rejectAll());
    assert.equal(hasConsent("analytics"), false);
    assert.notEqual(readConsent(), null);
  });

  it("la elección configurada respeta cada categoría", () => {
    saveConsent(customConsent({ analytics: true }));
    assert.equal(hasConsent("analytics"), true);
  });

  it("una versión antigua o un JSON roto vuelve a preguntar", () => {
    storage.setItem(CONSENT_KEY, JSON.stringify({ ...acceptAll(), version: CONSENT_VERSION - 1 }));
    assert.equal(hasConsent("analytics"), false);
    assert.equal(parseConsent("{no es json"), null);
    assert.equal(parseConsent(JSON.stringify({ version: CONSENT_VERSION, decidedAt: "x", choices: null })), null);
  });

  it("avisa a los suscriptores al guardar y al borrar", () => {
    let calls = 0;
    const off = subscribeConsent(() => {
      calls += 1;
    });
    saveConsent(acceptAll());
    clearConsent();
    off();
    saveConsent(rejectAll());
    assert.equal(calls, 2);
    assert.equal(storage.getItem(CONSENT_KEY) !== null, true);
  });
});
