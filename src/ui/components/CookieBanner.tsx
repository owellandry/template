import { useEffect, useState, useSyncExternalStore } from "react";
import { Link } from "react-router-dom";
import {
  readConsent,
  saveConsent,
  subscribeConsent,
} from "@/application/consent/consent-store";
import { acceptAll, customConsent, rejectAll } from "@/domain/consent/consent";
import { legalPath } from "@/domain/legal/legal-pages";
import { t } from "@/ui/i18n/i18n";

/** Contador que cambia al guardar o borrar, para que React relea la elección. */
let revision = 0;
subscribeConsent(() => {
  revision += 1;
});
const subscribe = (listener: () => void) => subscribeConsent(listener);
const snapshot = () => revision;

/** Abre de nuevo el panel desde el pie de página. */
export const OPEN_COOKIES_EVENT = "casa-lote:open-cookies";

export function CookieBanner() {
  const rev = useSyncExternalStore(subscribe, snapshot, snapshot);
  const [forced, setForced] = useState(false);
  const [configuring, setConfiguring] = useState(false);
  const [analytics, setAnalytics] = useState(false);
  void rev;

  // El pie de página puede reabrir el aviso.
  useEffect(() => {
    function reopen() {
      setForced(true);
      setConfiguring(true);
      setAnalytics(readConsent()?.choices.analytics === true);
    }
    window.addEventListener(OPEN_COOKIES_EVENT, reopen);
    return () => window.removeEventListener(OPEN_COOKIES_EVENT, reopen);
  }, []);

  const decided = readConsent() !== null;
  if (decided && !forced) return null;

  function finish(record: ReturnType<typeof acceptAll>) {
    saveConsent(record);
    setForced(false);
    setConfiguring(false);
  }

  return (
    <section className="cookie-banner" role="dialog" aria-modal="false" aria-labelledby="cookie-title">
      <h2 id="cookie-title">{t("cookies.title")}</h2>
      <p>
        {t("cookies.text")} <Link to={legalPath("cookies")}>{t("cookies.more")}</Link>
      </p>
      {configuring ? (
        <div className="cookie-options">
          <label>
            <input type="checkbox" checked disabled /> <strong>{t("cookies.necessary")}</strong>
            <span className="muted"> {t("cookies.necessaryText")}</span>
          </label>
          <label>
            <input
              type="checkbox"
              checked={analytics}
              onChange={(event) => setAnalytics(event.target.checked)}
            />{" "}
            <strong>{t("cookies.analytics")}</strong>
            <span className="muted"> {t("cookies.analyticsText")}</span>
          </label>
        </div>
      ) : null}
      <div className="cookie-actions">
        {/* Aceptar y rechazar tienen el mismo peso visual. */}
        <button type="button" className="btn" onClick={() => finish(rejectAll())}>
          {t("cookies.reject")}
        </button>
        <button type="button" className="btn" onClick={() => finish(acceptAll())}>
          {t("cookies.accept")}
        </button>
        {configuring ? (
          <button type="button" className="btn" onClick={() => finish(customConsent({ analytics }))}>
            {t("cookies.save")}
          </button>
        ) : (
          <button type="button" className="btn ghost" onClick={() => setConfiguring(true)}>
            {t("cookies.configure")}
          </button>
        )}
      </div>
    </section>
  );
}
