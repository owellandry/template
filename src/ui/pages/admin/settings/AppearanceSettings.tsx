import { useMemo, useState } from "react";
import { Field } from "@/ui/components/Field";
import { useShop } from "@/application/shop/shop-context";
import { isHexColor } from "@/domain/theme/contrast";
import { brand } from "@/domain/shared/brand";
import {
  COLOR_KEYS,
  FONT_PAIRS,
  MAX_ANNOUNCEMENT,
  MAX_FOOTER_LINKS,
  RADII,
  colorLabels,
  contrastChecks,
  defaultTheme,
  fontsUrl,
  footerVariants,
  headerVariants,
  themeCssVars,
  themeProblem,
  type FooterVariant,
  type HeaderVariant,
  type RadiusId,
  type ThemeColors,
  type ThemeConfig,
} from "@/domain/theme/theme";
import { ActionStatus, useAction } from "./use-action";

const DEFAULT_ANNOUNCEMENT = "El taller envía directo a casa · 3 a 7 días · envío gratis desde 50 €";

function ColorField({ id, value, onChange }: { id: keyof ThemeColors; value: string; onChange: (value: string) => void }) {
  const [text, setText] = useState(value);
  return (
    <div className="field">
      <span>{colorLabels[id]}</span>
      <div className="color-row">
        <input
          type="color"
          aria-label={`${colorLabels[id]} (selector)`}
          value={value}
          onChange={(event) => {
            setText(event.target.value);
            onChange(event.target.value);
          }}
        />
        <input
          aria-label={`${colorLabels[id]} (hex)`}
          value={text}
          maxLength={7}
          onChange={(event) => {
            setText(event.target.value);
            if (isHexColor(event.target.value)) onChange(event.target.value.toLowerCase());
          }}
          onBlur={() => setText(value)}
        />
      </div>
    </div>
  );
}

/** Editor de apariencia con vista previa en vivo y comprobación de contraste AA. */
export function AppearanceSettings() {
  const { settings, saveSettings } = useShop();
  const action = useAction();
  const [draft, setDraft] = useState<ThemeConfig>(() => structuredClone(settings.theme ?? defaultTheme()));
  const [linkKeys, setLinkKeys] = useState<string[]>(() => (settings.theme?.footerLinks ?? []).map(() => crypto.randomUUID()));
  const checks = useMemo(() => contrastChecks(draft), [draft]);
  const failing = checks.filter((check) => !check.ok);
  const vars = themeCssVars(draft) as React.CSSProperties;

  function patch(partial: Partial<ThemeConfig>) {
    setDraft((current) => ({ ...current, ...partial }));
  }

  function save() {
    const problem = themeProblem(draft);
    if (problem) {
      action.fail(problem);
      return;
    }
    if (failing.length > 0) {
      action.fail("Hay colores que no llegan al contraste AA. Corrígelos antes de guardar.");
      return;
    }
    void action.run(async () => {
      await saveSettings({ ...settings, theme: draft });
      return "Apariencia guardada. Ya se ve en la tienda.";
    });
  }

  return (
    <section className="note-card stack">
      <h2>Apariencia</h2>
      <p className="muted">Colores, tipografía, bordes y las variantes de cabecera y pie. La vista previa se actualiza sola.</p>
      <div className="theme-editor">
        <div className="stack">
          <fieldset className="stack">
            <legend>Colores</legend>
            <div className="theme-colors">
              {COLOR_KEYS.map((key) => (
                <ColorField
                  key={`${key}-${draft.colors[key]}`}
                  id={key}
                  value={draft.colors[key]}
                  onChange={(value) => setDraft((current) => ({ ...current, colors: { ...current.colors, [key]: value } }))}
                />
              ))}
            </div>
          </fieldset>

          <Field label="Tipografía">
            <select value={draft.fontPair} onChange={(event) => patch({ fontPair: event.target.value as ThemeConfig["fontPair"] })}>
              {FONT_PAIRS.map((pair) => (
                <option key={pair.id} value={pair.id}>{pair.label}</option>
              ))}
            </select>
          </Field>

          <Field label="Bordes">
            <select value={draft.radius} onChange={(event) => patch({ radius: event.target.value as RadiusId })}>
              {(Object.keys(RADII) as RadiusId[]).map((id) => (
                <option key={id} value={id}>{RADII[id].label}</option>
              ))}
            </select>
          </Field>

          <Field label="Cabecera">
            <select value={draft.header} onChange={(event) => patch({ header: event.target.value as HeaderVariant })}>
              {(Object.keys(headerVariants) as HeaderVariant[]).map((id) => (
                <option key={id} value={id}>{headerVariants[id]}</option>
              ))}
            </select>
          </Field>

          <Field label="Pie de página">
            <select value={draft.footer} onChange={(event) => patch({ footer: event.target.value as FooterVariant })}>
              {(Object.keys(footerVariants) as FooterVariant[]).map((id) => (
                <option key={id} value={id}>{footerVariants[id]}</option>
              ))}
            </select>
          </Field>

          <label className="check">
            <input type="checkbox" checked={draft.showAnnouncement} onChange={(event) => patch({ showAnnouncement: event.target.checked })} />
            Mostrar la franja de anuncio de arriba
          </label>
          {draft.showAnnouncement ? (
            <Field label={`Texto del anuncio (máx. ${MAX_ANNOUNCEMENT}; vacío = el de siempre)`}>
              <input maxLength={MAX_ANNOUNCEMENT} value={draft.announcement} onChange={(event) => patch({ announcement: event.target.value })} />
            </Field>
          ) : null}

          <fieldset className="stack">
            <legend>Enlaces extra del pie (máx. {MAX_FOOTER_LINKS})</legend>
            {draft.footerLinks.map((link, index) => (
              <div className="two" key={linkKeys[index] ?? index}>
                <Field label="Texto">
                  <input
                    value={link.label}
                    maxLength={40}
                    onChange={(event) =>
                      patch({ footerLinks: draft.footerLinks.map((entry, i) => (i === index ? { ...entry, label: event.target.value } : entry)) })
                    }
                  />
                </Field>
                <Field label="Dirección (/ruta o https://…)">
                  <input
                    value={link.url}
                    onChange={(event) =>
                      patch({ footerLinks: draft.footerLinks.map((entry, i) => (i === index ? { ...entry, url: event.target.value } : entry)) })
                    }
                  />
                </Field>
                <button className="btn tiny danger" type="button" onClick={() => {
                    patch({ footerLinks: draft.footerLinks.filter((_, i) => i !== index) });
                    setLinkKeys((keys) => keys.filter((_, i) => i !== index));
                  }}>
                  Quitar enlace
                </button>
              </div>
            ))}
            {draft.footerLinks.length < MAX_FOOTER_LINKS ? (
              <button className="btn tiny" type="button" onClick={() => {
                  patch({ footerLinks: [...draft.footerLinks, { label: "", url: "/" }] });
                  setLinkKeys((keys) => [...keys, crypto.randomUUID()]);
                }}>
                Añadir enlace
              </button>
            ) : null}
          </fieldset>
        </div>

        <div className="stack sticky-preview">
          <h3>Vista previa</h3>
          <link rel="stylesheet" href={fontsUrl(draft)} />
          <section className="theme-preview" style={vars} data-header={draft.header} data-footer={draft.footer} aria-label="Vista previa de la tienda">
            {draft.showAnnouncement ? <p className="announcement">{draft.announcement || DEFAULT_ANNOUNCEMENT}</p> : null}
            <header className="site-header">
              <div className="header-row" style={{ padding: "0 20px" }}>
                <span className="brand">{brand.name}</span>
                <nav aria-hidden="true">
                  <a href="#vista-previa" tabIndex={-1}>Catálogo</a>
                  <a href="#vista-previa" tabIndex={-1}>Cesta</a>
                </nav>
              </div>
            </header>
            <div className="preview-body">
              <h3>Piezas hechas con calma</h3>
              <div className="preview-card">
                <strong>Lámpara de mesa</strong>
                <p>Barro claro y luz cálida.</p>
              </div>
              <span className="preview-btn">Añadir a la cesta</span>
            </div>
            <footer className="site-footer">
              <div className="footer-grid">
                <div>
                  <p className="brand footer-brand">{brand.name}</p>
                  <p>El taller lo manda a casa.</p>
                </div>
                <nav className="footer-links" aria-hidden="true">
                  <a href="#vista-previa" tabIndex={-1}>Catálogo</a>
                  {draft.footerLinks.filter((link) => link.label).map((link) => (
                    <a key={`${link.label}${link.url}`} href="#vista-previa" tabIndex={-1}>{link.label}</a>
                  ))}
                </nav>
              </div>
            </footer>
          </section>

          <h3>Contraste (WCAG AA, mínimo 4,5:1)</h3>
          <ul className="contrast-list" aria-label="Comprobación de contraste">
            {checks.map((check) => (
              <li key={check.id} className={check.ok ? "ok" : "bad"}>
                {check.ok ? "✓" : "✗"} {check.label}: {check.ratio.toFixed(2)}:1
              </li>
            ))}
          </ul>
          {failing.length > 0 ? <p className="form-error" role="alert">Cambia los colores marcados con ✗ para poder guardar.</p> : null}
        </div>
      </div>
      <ActionStatus error={action.error} message={action.message} />
      <div className="hero-actions">
        <button className="btn solid" type="button" disabled={action.pending || failing.length > 0} onClick={save}>
          {action.pending ? "Guardando…" : "Guardar apariencia"}
        </button>
        <button className="btn" type="button" onClick={() => { setDraft(defaultTheme()); setLinkKeys([]); }}>
          Volver al tema de fábrica
        </button>
      </div>
    </section>
  );
}
