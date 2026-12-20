import { availableLocales, currentLocale, languageSelectorVisible, setLocale, t } from "@/ui/i18n/i18n";

/** Solo se pinta si hay más de un idioma disponible. */
export function LanguageSelector() {
  if (!languageSelectorVisible()) return null;
  return (
    <label className="field">
      <span>{t("shell.language")}</span>
      <select
        value={currentLocale()}
        onChange={(event) => {
          setLocale(event.target.value);
          document.documentElement.lang = event.target.value;
          window.location.reload();
        }}
      >
        {availableLocales().map((locale) => (
          <option key={locale} value={locale}>
            {locale}
          </option>
        ))}
      </select>
    </label>
  );
}
