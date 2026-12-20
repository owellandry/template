import { es, type Dictionary, type MessageKey } from "./es";

export type { MessageKey } from "./es";

/** Idiomas disponibles. Con uno solo, el selector no se muestra. */
export const dictionaries: Record<string, Dictionary> = { es };
export const DEFAULT_LOCALE = "es";

/** Etiqueta BCP 47 para formatear números y monedas. */
export const localeTags: Record<string, string> = { es: "es-ES" };

let current = DEFAULT_LOCALE;

export function availableLocales(): string[] {
  return Object.keys(dictionaries);
}

export function currentLocale(): string {
  return current;
}

export function localeTag(locale: string = current): string {
  return localeTags[locale] ?? localeTags[DEFAULT_LOCALE] ?? "es-ES";
}

export function setLocale(locale: string): boolean {
  if (!(locale in dictionaries)) return false;
  current = locale;
  return true;
}

export function languageSelectorVisible(): boolean {
  return availableLocales().length > 1;
}

/** Traduce una clave; si falta en el idioma actual, usa el español. `{nombre}` se sustituye con `params`. */
export function t(key: MessageKey, params?: Record<string, string | number>): string {
  const template = dictionaries[current]?.[key] ?? es[key];
  if (!params) return template;
  return template.replace(/\{(\w+)\}/g, (match, name: string) =>
    name in params ? String(params[name]) : match,
  );
}
