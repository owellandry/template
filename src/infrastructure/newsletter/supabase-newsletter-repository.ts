import type { NewsletterRepository } from "@/application/ports/newsletter-repository";
import {
  NEWSLETTER_SUBSCRIBE_PATH,
  newsletterProblem,
  normalizeEmail,
  type NewsletterApiError,
} from "@/domain/newsletter/newsletter";

type Fetcher = (input: string, init?: RequestInit) => Promise<Response>;

/**
 * Newsletter con Supabase: el alta pasa por el Worker (doble opt-in por correo).
 * El insert anónimo directo en `newsletter_subscribers` está cerrado por RLS.
 */
export function createSupabaseNewsletterRepository(
  fetcher: Fetcher = (input, init) => fetch(input, init),
): NewsletterRepository {
  return {
    async subscribe(input) {
      const problem = newsletterProblem(input);
      if (problem) throw new Error(problem);
      let response: Response;
      try {
        response = await fetcher(NEWSLETTER_SUBSCRIBE_PATH, {
          method: "POST",
          headers: { "content-type": "application/json", accept: "application/json" },
          body: JSON.stringify({ email: normalizeEmail(input.email), consent: input.consent }),
        });
      } catch {
        throw new Error("No hemos podido apuntarte. Inténtalo de nuevo en un rato.");
      }
      if (!response.ok) {
        const body = (await response.json().catch(() => null)) as Partial<NewsletterApiError> | null;
        throw new Error(body?.message || "No hemos podido apuntarte. Inténtalo de nuevo en un rato.");
      }
      return { status: "pending" };
    },
  };
}
