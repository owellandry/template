import { useId, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { legalPath } from "@/domain/legal/legal-pages";
import { newsletterProblem } from "@/domain/newsletter/newsletter";
import type { NewsletterRepository } from "@/application/ports/newsletter-repository";
import { createNewsletterRepository } from "@/infrastructure/newsletter/newsletter";
import { t } from "@/ui/i18n/i18n";

type Status = { kind: "idle" } | { kind: "sending" } | { kind: "done"; pending: boolean } | { kind: "error"; message: string };

/** `repository` solo se pasa en tests; en la tienda se elige según el backend. */
export function NewsletterForm({ repository: injected }: { repository?: NewsletterRepository } = {}) {
  const id = useId();
  const [email, setEmail] = useState("");
  const [consent, setConsent] = useState(false);
  const [status, setStatus] = useState<Status>({ kind: "idle" });

  async function submit(event: FormEvent) {
    event.preventDefault();
    const problem = newsletterProblem({ email, consent });
    if (problem) {
      setStatus({ kind: "error", message: problem });
      return;
    }
    setStatus({ kind: "sending" });
    try {
      const repository = injected ?? (await createNewsletterRepository());
      const result = await repository.subscribe({ email, consent });
      setEmail("");
      setConsent(false);
      setStatus({ kind: "done", pending: result.status === "pending" });
    } catch (error) {
      setStatus({
        kind: "error",
        message: error instanceof Error ? error.message : t("newsletter.error"),
      });
    }
  }

  return (
    <form className="newsletter" onSubmit={submit} noValidate aria-labelledby={`${id}-title`}>
      <h2 id={`${id}-title`}>{t("newsletter.title")}</h2>
      <p>{t("newsletter.intro")}</p>
      <div className="newsletter-row">
        <label className="sr-only" htmlFor={`${id}-email`}>
          {t("newsletter.email")}
        </label>
        <input
          id={`${id}-email`}
          type="email"
          autoComplete="email"
          placeholder={t("newsletter.email")}
          value={email}
          onChange={(event) => setEmail(event.target.value)}
        />
        <button className="btn solid" type="submit" disabled={status.kind === "sending"}>
          {status.kind === "sending" ? t("newsletter.sending") : t("newsletter.submit")}
        </button>
      </div>
      <label className="check">
        <input type="checkbox" checked={consent} onChange={(event) => setConsent(event.target.checked)} />
        <span>
          {t("newsletter.consent")} <Link to={legalPath("privacidad")}>{t("newsletter.privacy")}</Link>.
        </span>
      </label>
      <div aria-live="polite" role="status">
        {status.kind === "done" ? <p>{t(status.pending ? "newsletter.pending" : "newsletter.done")}</p> : null}
        {status.kind === "error" ? <p className="form-error" role="alert">{status.message}</p> : null}
      </div>
    </form>
  );
}
