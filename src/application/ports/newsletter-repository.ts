import type { NewsletterInput, NewsletterSubscribeResult } from "@/domain/newsletter/newsletter";

export type NewsletterRepository = {
  /** Alta idempotente: apuntarse dos veces con el mismo correo no falla. */
  subscribe: (input: NewsletterInput) => Promise<NewsletterSubscribeResult>;
};
