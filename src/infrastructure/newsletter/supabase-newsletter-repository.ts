import type { NewsletterRepository } from "@/application/ports/newsletter-repository";
import { newsletterProblem, normalizeEmail } from "@/domain/newsletter/newsletter";
import { supabase } from "@/infrastructure/supabase/supabase-client";

export function createSupabaseNewsletterRepository(): NewsletterRepository {
  return {
    async subscribe(input) {
      const problem = newsletterProblem(input);
      if (problem) throw new Error(problem);
      const { error } = await supabase()
        .from("newsletter_subscribers")
        .insert({ email: normalizeEmail(input.email), consent_at: new Date().toISOString() });
      // 23505: ya estaba apuntado. Se trata como éxito para no revelar quién está en la lista.
      if (error && error.code !== "23505") {
        throw new Error("No hemos podido apuntarte. Inténtalo de nuevo en un rato.");
      }
    },
  };
}
