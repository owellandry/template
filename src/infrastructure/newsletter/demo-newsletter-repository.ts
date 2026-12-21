import type { NewsletterRepository } from "@/application/ports/newsletter-repository";
import { newsletterProblem, normalizeEmail, type NewsletterSubscriber } from "@/domain/newsletter/newsletter";

export const NEWSLETTER_KEY = "casa-lote-newsletter";

export function createDemoNewsletterRepository(
  storage: Pick<Storage, "getItem" | "setItem">,
  now: () => Date = () => new Date(),
): NewsletterRepository & { list: () => NewsletterSubscriber[] } {
  function list(): NewsletterSubscriber[] {
    try {
      const value: unknown = JSON.parse(storage.getItem(NEWSLETTER_KEY) ?? "[]");
      return Array.isArray(value) ? (value as NewsletterSubscriber[]) : [];
    } catch {
      return [];
    }
  }
  return {
    list,
    async subscribe(input) {
      const problem = newsletterProblem(input);
      if (problem) throw new Error(problem);
      const email = normalizeEmail(input.email);
      const all = list();
      // Demo: sin correos, así que el doble opt-in se confirma al instante.
      if (!all.some((entry) => entry.email === email)) {
        all.push({ email, consentAt: now().toISOString(), confirmed: true });
        storage.setItem(NEWSLETTER_KEY, JSON.stringify(all));
      }
      return { status: "confirmed" };
    },
  };
}
