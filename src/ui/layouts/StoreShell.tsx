import { Suspense, useEffect, useState } from "react";
import { Link, Outlet, useLocation } from "react-router-dom";
import { brand } from "@/domain/shared/brand";
import { useCustomer } from "@/application/customer/customer-context";
import { useShop } from "@/application/shop/shop-context";
import { organizationJsonLd } from "@/domain/seo/json-ld";
import { legalLinks, legalPath } from "@/domain/legal/legal-pages";
import { CookieBanner, OPEN_COOKIES_EVENT } from "@/ui/components/CookieBanner";
import { LanguageSelector } from "@/ui/components/LanguageSelector";
import { NewsletterForm } from "@/ui/components/NewsletterForm";
import { t } from "@/ui/i18n/i18n";
import { useJsonLd } from "@/ui/seo/use-seo";
import { startAnalytics } from "@/infrastructure/analytics/cloudflare-analytics";

export function StoreShell() {
  const { cart, mode, error, settings } = useShop();
  const theme = settings.theme;
  const { session } = useCustomer();
  const [open, setOpen] = useState(false);
  const location = useLocation();
  const count = cart.reduce((sum, line) => sum + line.qty, 0);

  useJsonLd(
    "seo-organization",
    organizationJsonLd(
      { name: brand.name, email: brand.supportEmail, legalName: brand.legalName || undefined },
      window.location.origin,
    ),
  );

  // Cloudflare Web Analytics: solo con consentimiento, y se quita si se revoca.
  useEffect(() => startAnalytics(), []);

  useEffect(() => {
    setOpen(false);
    window.scrollTo(0, 0);
  }, [location.pathname]);

  return (
    <div className="store">
      {theme?.showAnnouncement === false ? null : (
        <p className="announcement">{theme?.announcement ? theme.announcement : t("shell.announcement")}</p>
      )}
      <header className="site-header">
        <div className="wrap header-row">
          <Link className="brand" to="/">
            {brand.name}
          </Link>
          <button
            className="menu-btn"
            type="button"
            aria-expanded={open}
            aria-controls="nav-principal"
            onClick={() => setOpen((value) => !value)}
          >
            {t("shell.menu")}
          </button>
          <nav id="nav-principal" aria-label={t("shell.nav.main")} className={open ? "open" : ""}>
            <Link to="/catalogo">{t("shell.nav.catalog")}</Link>
            <Link to="/seguimiento">{t("shell.nav.track")}</Link>
            <Link to="/favoritos">{t("shell.nav.favorites")}</Link>
            <Link to={session ? "/cuenta" : "/cuenta/entrar"}>
              {session ? t("shell.nav.account") : t("shell.nav.signIn")}
            </Link>
            <Link to="/cesta">{count > 0 ? t("shell.nav.cartCount", { count }) : t("shell.nav.cart")}</Link>
          </nav>
        </div>
      </header>
      <p className="sr-only" role="status" aria-live="polite">
        {count > 0 ? t("shell.cartStatus", { count }) : ""}
      </p>
      {error ? (
        <p className="banner wrap" role="alert">
          {error}
        </p>
      ) : null}
      <main id="contenido" tabIndex={-1}>
        <Suspense fallback={<p className="boot" role="status">{t("shell.loading")}</p>}>
          <Outlet />
        </Suspense>
      </main>
      <footer className="site-footer">
        <div className="wrap footer-grid">
          <div>
            <p className="brand footer-brand">{brand.name}</p>
            <p>{t("shell.footer.tagline")}</p>
          </div>
          <nav className="footer-links" aria-label={t("shell.footer.links")}>
            <Link to="/catalogo">{t("shell.nav.catalog")}</Link>
            <Link to="/seguimiento">{t("shell.footer.track")}</Link>
            {theme?.footerLinks.map((link) =>
              link.url.startsWith("/") ? (
                <Link key={`${link.label}${link.url}`} to={link.url}>
                  {link.label}
                </Link>
              ) : (
                <a key={`${link.label}${link.url}`} href={link.url} rel="noopener noreferrer">
                  {link.label}
                </a>
              ),
            )}
            <Link to="/admin">{t("shell.footer.panel")}</Link>
          </nav>
          <div className="footer-extra">
            <NewsletterForm />
            <nav className="legal-nav" aria-label={t("shell.footer.legal")}>
              {legalLinks.map((link) => (
                <Link key={link.slug} to={legalPath(link.slug)}>
                  {link.label}
                </Link>
              ))}
              <button
                type="button"
                className="link-btn"
                onClick={() => window.dispatchEvent(new Event(OPEN_COOKIES_EVENT))}
              >
                {t("shell.footer.cookies")}
              </button>
            </nav>
            <LanguageSelector />
          </div>
          {mode === "demo" ? <p className="muted">{t("shell.footer.demo")}</p> : null}
        </div>
      </footer>
      <CookieBanner />
    </div>
  );
}
