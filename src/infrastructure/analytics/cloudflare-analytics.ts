import { hasConsent, subscribeConsent } from "@/application/consent/consent-store";
import {
  ANALYTICS_SCRIPT_ID,
  ANALYTICS_SCRIPT_SRC,
  parsePublicConfig,
  PUBLIC_CONFIG_PATH,
  type PublicConfig,
} from "@/domain/analytics/analytics";

type Fetcher = (input: string, init?: RequestInit) => Promise<Response>;

export type AnalyticsDeps = {
  fetcher?: Fetcher;
  doc?: Document;
  consent?: () => boolean;
  subscribe?: (listener: () => void) => () => void;
};

/** Pide la configuración pública al Worker. Sin Worker (o con error) no hay analítica. */
export async function fetchPublicConfig(fetcher: Fetcher = (input, init) => fetch(input, init)): Promise<PublicConfig> {
  try {
    const response = await fetcher(PUBLIC_CONFIG_PATH, { headers: { accept: "application/json" } });
    if (!response.ok) return { analyticsToken: null };
    return parsePublicConfig(await response.json());
  } catch {
    return { analyticsToken: null };
  }
}

export function injectAnalytics(doc: Document, token: string): void {
  if (doc.getElementById(ANALYTICS_SCRIPT_ID)) return;
  const script = doc.createElement("script");
  script.id = ANALYTICS_SCRIPT_ID;
  script.defer = true;
  script.src = ANALYTICS_SCRIPT_SRC;
  script.setAttribute("data-cf-beacon", JSON.stringify({ token }));
  doc.head.appendChild(script);
}

export function removeAnalytics(doc: Document): void {
  doc.getElementById(ANALYTICS_SCRIPT_ID)?.remove();
}

/**
 * Carga Cloudflare Web Analytics solo mientras `hasConsent('analytics')` sea verdadero y
 * quita el script en cuanto se revoca. Devuelve la función que lo detiene todo.
 * (Un beacon que ya se ejecutó no se puede descargar de la página en curso: deja de
 * cargarse en las siguientes navegaciones completas.)
 */
export function startAnalytics(deps: AnalyticsDeps = {}): () => void {
  const doc = deps.doc ?? document;
  const consent = deps.consent ?? (() => hasConsent("analytics"));
  const subscribe = deps.subscribe ?? subscribeConsent;
  let token: string | null = null;
  let stopped = false;
  let requested = false;

  const sync = () => {
    if (stopped) return;
    if (!consent()) {
      removeAnalytics(doc);
      return;
    }
    if (token) {
      injectAnalytics(doc, token);
      return;
    }
    // La configuración se pide una sola vez, y solo cuando ya hay consentimiento.
    if (!requested) {
      requested = true;
      void fetchPublicConfig(deps.fetcher).then((config) => {
        token = config.analyticsToken;
        sync();
      });
    }
  };

  const unsubscribe = subscribe(sync);
  sync();
  return () => {
    stopped = true;
    unsubscribe();
    removeAnalytics(doc);
  };
}
