import { Link, useParams } from "react-router-dom";
import { NEWSLETTER_OUTCOMES, type NewsletterOutcome } from "@/domain/newsletter/newsletter";
import { t } from "@/ui/i18n/i18n";
import { useTitle } from "@/ui/hooks/use-title";

function isOutcome(value: string | undefined): value is NewsletterOutcome {
  return NEWSLETTER_OUTCOMES.some((outcome) => outcome === value);
}

/** Destino de los enlaces del correo de la newsletter: /boletin/confirmado | baja | error. */
export function NewsletterResultPage() {
  const { estado } = useParams();
  const outcome: NewsletterOutcome = isOutcome(estado) ? estado : "error";
  useTitle(t(`newsletterResult.${outcome}.title`));
  return (
    <div className="wrap page narrow">
      <h1 tabIndex={-1}>{t(`newsletterResult.${outcome}.title`)}</h1>
      <p role={outcome === "error" ? "alert" : "status"}>{t(`newsletterResult.${outcome}.text`)}</p>
      <p>
        <Link to="/catalogo">{t("newsletterResult.back")}</Link>
      </p>
    </div>
  );
}
