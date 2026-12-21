import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { newsletterProblem, normalizeEmail } from "@/domain/newsletter/newsletter";
import { createDemoNewsletterRepository } from "@/infrastructure/newsletter/demo-newsletter-repository";
import { MemoryStorage } from "./helpers/memory-storage";

describe("newsletter: dominio", () => {
  it("exige correo válido y consentimiento explícito", () => {
    assert.match(newsletterProblem({ email: "", consent: true }) ?? "", /correo/i);
    assert.match(newsletterProblem({ email: "no-es-correo", consent: true }) ?? "", /válido/);
    assert.match(newsletterProblem({ email: "a@b.es", consent: false }) ?? "", /casilla/);
    assert.equal(newsletterProblem({ email: " Ana@Correo.ES ", consent: true }), null);
  });

  it("normaliza el correo", () => {
    assert.equal(normalizeEmail("  Ana@Correo.ES "), "ana@correo.es");
  });
});

describe("newsletter: adaptador demo", () => {
  it("guarda el alta con la fecha de consentimiento y la confirma al instante (demo)", async () => {
    const repo = createDemoNewsletterRepository(new MemoryStorage(), () => new Date("2026-03-01T10:00:00Z"));
    await repo.subscribe({ email: "Ana@Correo.es", consent: true });
    assert.deepEqual(repo.list(), [{ email: "ana@correo.es", consentAt: "2026-03-01T10:00:00.000Z", confirmed: true }]);
  });

  it("es idempotente y rechaza sin consentimiento", async () => {
    const repo = createDemoNewsletterRepository(new MemoryStorage());
    await repo.subscribe({ email: "a@b.es", consent: true });
    await repo.subscribe({ email: "A@B.es", consent: true });
    assert.equal(repo.list().length, 1);
    await assert.rejects(repo.subscribe({ email: "c@d.es", consent: false }), /casilla/);
    assert.equal(repo.list().length, 1);
  });
});
