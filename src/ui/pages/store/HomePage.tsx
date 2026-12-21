import { Link } from "react-router-dom";
import { ProductCard } from "@/ui/components/visuals";
import { useTitle } from "@/ui/hooks/use-title";
import { euros } from "@/domain/shared/money";
import { t } from "@/ui/i18n/i18n";
import { leadLabel } from "@/ui/i18n/store-labels";
import { useShop } from "@/application/shop/shop-context";

export function HomePage() {
  useTitle();
  const { ready, products } = useShop();
  const visible = products.filter((product) => product.active);
  const featured = visible.filter((product) => product.featured).slice(0, 4);
  const hero = featured[0];

  return (
    <div className="wrap page">
      <section className="hero">
        <div>
          <p className="eyebrow">{t("home.eyebrow")}</p>
          <h1>{t("home.title")}</h1>
          <p className="lede">{t("home.lede")}</p>
          <div className="hero-actions">
            <Link className="btn solid" to="/catalogo">
              {t("home.seePieces")}
            </Link>
            <Link className="btn" to="/seguimiento">
              {t("home.track")}
            </Link>
          </div>
          <p className="muted" style={{ marginTop: "1.2rem", fontSize: "0.92rem" }}>
            {t("home.shippingNote")}
          </p>
        </div>
        {hero ? (
          <Link className="ticket" to={`/producto/${hero.slug}`}>
            <p className="eyebrow">{t("home.ticket")}</p>
            <strong>{hero.name}</strong>
            <span>{leadLabel(hero.leadDays)}</span>
            <b>{euros(hero.priceCents)}</b>
          </Link>
        ) : null}
      </section>

      <section className="steps">
        <article>
          <span>01</span>
          <h2>{t("home.step1.title")}</h2>
          <p>{t("home.step1.text")}</p>
        </article>
        <article>
          <span>02</span>
          <h2>{t("home.step2.title")}</h2>
          <p>{t("home.step2.text")}</p>
        </article>
        <article>
          <span>03</span>
          <h2>{t("home.step3.title")}</h2>
          <p>{t("home.step3.text")}</p>
        </article>
      </section>

      <section>
        <div className="section-head">
          <h2>{t("home.featured")}</h2>
          <Link to="/catalogo">{t("common.seeAll")}</Link>
        </div>
        {!ready ? <p className="muted" role="status">{t("common.loadingShop")}</p> : null}
        {ready && featured.length === 0 ? (
          <div className="empty-state">
            <p className="empty">{t("home.noFeatured")}</p>
            <Link className="btn solid" to="/catalogo">
              {t("home.goCatalog")}
            </Link>
          </div>
        ) : null}
        {ready && featured.length > 0 ? (
          <div className="product-grid">
            {featured.map((product) => (
              <ProductCard key={product.id} product={product} />
            ))}
          </div>
        ) : null}
      </section>
    </div>
  );
}
