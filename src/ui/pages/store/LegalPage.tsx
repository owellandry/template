import { Link, useParams } from "react-router-dom";
import { brand } from "@/domain/shared/brand";
import { isLegalSlug, legalDocument, missingLegalData } from "@/domain/legal/legal-pages";
import { useSeo } from "@/ui/seo/use-seo";
import { t } from "@/ui/i18n/i18n";

export function LegalPage() {
  const { slug } = useParams();
  const doc = isLegalSlug(slug) ? legalDocument(slug, brand) : null;
  useSeo({
    title: doc?.title ?? "Página legal",
    description: doc?.summary,
    noindex: !doc,
  });

  if (!doc) {
    return (
      <div className="wrap page">
        <h1>{t("legal.notFound")}</h1>
        <Link to="/">{t("legal.back")}</Link>
      </div>
    );
  }

  const missing = missingLegalData(brand);

  return (
    <div className="narrow page legal-page">
      <h1>{doc.title}</h1>
      <p className="lede">{doc.summary}</p>
      <p className="legal-notice" role="note">
        {t("legal.draftNotice")}
      </p>
      {missing.length > 0 ? (
        <p className="legal-notice" role="note">
          {t("legal.missing", { fields: missing.join(", ") })}
        </p>
      ) : null}
      {doc.sections.map((section) => (
        <section key={section.heading}>
          <h2>{section.heading}</h2>
          {section.paragraphs.map((paragraph) => (
            <p key={paragraph}>{paragraph}</p>
          ))}
        </section>
      ))}
    </div>
  );
}
