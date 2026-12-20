import type { NewsletterRepository } from "@/application/ports/newsletter-repository";
import { supabaseConfigured } from "@/infrastructure/supabase/supabase-config";

/** Elige el adaptador según el backend; el de Supabase se carga bajo demanda. */
export async function createNewsletterRepository(): Promise<NewsletterRepository> {
  if (supabaseConfigured()) {
    const { createSupabaseNewsletterRepository } = await import("./supabase-newsletter-repository");
    return createSupabaseNewsletterRepository();
  }
  const { createDemoNewsletterRepository } = await import("./demo-newsletter-repository");
  return createDemoNewsletterRepository(localStorage);
}
