import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ProductVisual } from "@/ui/components/visuals";
import { Field } from "@/ui/components/Field";
import { stockLabel } from "@/ui/labels";
import { marginPercent } from "@/domain/pricing/pricing";
import { useShop } from "@/application/shop/shop-context";
import { euros } from "@/domain/shared/money";
import { useTitle } from "@/ui/hooks/use-title";
import { bulkPatchProblem, filterByArchive, type ArchiveView, type BulkPatch } from "@/domain/product/bulk";

type Visibility = "" | "visible" | "oculta";

export function ProductsPage() {
  useTitle("Piezas");
  const { products, suppliers, duplicateProduct, setProductArchived, bulkUpdateProducts } = useShop();
  const [view, setView] = useState<ArchiveView>("activas");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [percent, setPercent] = useState("");
  const [category, setCategory] = useState("");
  const [visibility, setVisibility] = useState<Visibility>("");
  const [supplierId, setSupplierId] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [pending, setPending] = useState(false);

  const shown = useMemo(() => filterByArchive(products, view), [products, view]);
  const archivedCount = products.filter((product) => product.archived === true).length;
  const categories = useMemo(() => [...new Set(products.map((product) => product.category))].sort(), [products]);
  const chosen = shown.filter((product) => selected.has(product.id));
  const allChosen = shown.length > 0 && chosen.length === shown.length;

  function toggle(id: string) {
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  async function run(task: () => Promise<string>) {
    setPending(true);
    setError("");
    setMessage("");
    try {
      setMessage(await task());
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "No pude completar la acción.");
    } finally {
      setPending(false);
    }
  }

  function buildPatch(): BulkPatch {
    const patch: BulkPatch = {};
    if (percent.trim() !== "") patch.pricePercent = Number(percent.replace(",", "."));
    if (category.trim() !== "") patch.category = category;
    if (visibility !== "") patch.active = visibility === "visible";
    if (supplierId !== "") patch.supplierId = supplierId;
    return patch;
  }

  function applyBulk() {
    const patch = buildPatch();
    const problem = bulkPatchProblem(patch);
    if (problem) {
      setError(problem);
      setMessage("");
      return;
    }
    const count = chosen.length;
    if (!window.confirm(`Vas a cambiar ${count} ${count === 1 ? "pieza" : "piezas"}. ¿Seguimos?`)) return;
    void run(async () => {
      const { done, failed } = await bulkUpdateProducts(
        chosen.map((product) => product.id),
        patch,
      );
      if (failed.length > 0) throw new Error(`Se cambiaron ${done} y fallaron ${failed.length}: ${failed.join(" · ")}`);
      setPercent("");
      setCategory("");
      setVisibility("");
      setSupplierId("");
      setSelected(new Set());
      return `Se ${done === 1 ? "cambió 1 pieza" : `cambiaron ${done} piezas`}.`;
    });
  }

  return (
    <div className="page">
      <div className="admin-wrap">
        <div className="admin-page-header">
          <div>
            <p className="eyebrow">Catálogo</p>
            <h1>Piezas</h1>
          </div>
          <Link className="btn solid" to="/admin/productos/nueva">
            Nueva pieza
          </Link>
        </div>

        <fieldset className="toolbar plain-fieldset">
          <legend className="sr-only">Qué piezas ver</legend>
          {(
            [
              ["activas", "Activas"],
              ["archivadas", `Archivadas (${archivedCount})`],
              ["todas", "Todas"],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              className={`btn tiny ${view === key ? "solid" : ""}`}
              aria-pressed={view === key}
              onClick={() => {
                setView(key);
                setSelected(new Set());
              }}
            >
              {label}
            </button>
          ))}
          {shown.length > 0 ? (
            <label className="check">
              <input
                type="checkbox"
                checked={allChosen}
                onChange={() => setSelected(allChosen ? new Set() : new Set(shown.map((product) => product.id)))}
              />
              Seleccionar todas
            </label>
          ) : null}
        </fieldset>

        {chosen.length > 0 ? (
          <section className="form-section bulk-bar" aria-label="Edición masiva">
            <h2>{chosen.length === 1 ? "1 pieza elegida" : `${chosen.length} piezas elegidas`}</h2>
            <div className="report-filters">
              <Field label="Precio de venta (± %)">
                <input inputMode="decimal" placeholder="p. ej. 10 o -15" value={percent} onChange={(event) => setPercent(event.target.value)} />
              </Field>
              <Field label="Categoría">
                <input list="categorias" value={category} onChange={(event) => setCategory(event.target.value)} />
                <datalist id="categorias">
                  {categories.map((entry) => (
                    <option key={entry} value={entry} />
                  ))}
                </datalist>
              </Field>
              <Field label="Visibilidad">
                <select value={visibility} onChange={(event) => setVisibility(event.target.value as Visibility)}>
                  <option value="">No cambiar</option>
                  <option value="visible">Visible en la tienda</option>
                  <option value="oculta">Oculta</option>
                </select>
              </Field>
              <Field label="Proveedor">
                <select value={supplierId} onChange={(event) => setSupplierId(event.target.value)}>
                  <option value="">No cambiar</option>
                  {suppliers.map((supplier) => (
                    <option key={supplier.id} value={supplier.id}>
                      {supplier.name}
                    </option>
                  ))}
                </select>
              </Field>
            </div>
            <div className="hero-actions">
              <button className="btn solid" type="button" disabled={pending} onClick={applyBulk}>
                {pending ? "Aplicando…" : "Aplicar a las elegidas"}
              </button>
              <button className="btn" type="button" onClick={() => setSelected(new Set())}>
                Quitar selección
              </button>
            </div>
          </section>
        ) : null}

        {error ? <p className="form-error" role="alert">{error}</p> : null}
        {message ? <p className="coupon-ok" role="status">{message}</p> : null}

        {shown.length === 0 ? (
          <div className="empty-state">
            <p className="empty">{view === "archivadas" ? "No hay piezas archivadas." : "Todavía no hay piezas."}</p>
          </div>
        ) : (
          <ul className="admin-cards">
            {shown.map((product) => {
              const supplier = suppliers.find((entry) => entry.id === product.supplierId);
              return (
                <li key={product.id} className="product-row">
                  <input
                    type="checkbox"
                    aria-label={`Elegir ${product.name}`}
                    checked={selected.has(product.id)}
                    onChange={() => toggle(product.id)}
                  />
                  <Link to={`/admin/productos/${product.id}`} className="admin-card with-visual">
                    <ProductVisual product={product} />
                    <div>
                      <h2>{product.name}</h2>
                      <p className="muted">
                        {supplier?.name ?? "Sin proveedor"} · {product.supplierSku} · {stockLabel[product.supplierStock]}
                        {product.variants.length > 0
                          ? ` · ${product.variants.length} variantes`
                          : product.stock !== null
                            ? ` · ${product.stock} en stock`
                            : ""}
                        {product.archived ? " · archivada" : product.active ? "" : " · oculta"}
                      </p>
                      <p>
                        Venta {euros(product.priceCents)} · coste {euros(product.costCents)} · margen{" "}
                        {marginPercent(product.priceCents, product.costCents)}%
                      </p>
                    </div>
                  </Link>
                  <div className="row-actions">
                    <button
                      className="btn tiny"
                      type="button"
                      disabled={pending}
                      onClick={() =>
                        void run(async () => {
                          await duplicateProduct(product.id);
                          return `Copia de «${product.name}» creada (oculta, para que la revises).`;
                        })
                      }
                    >
                      Duplicar
                    </button>
                    <button
                      className="btn tiny"
                      type="button"
                      disabled={pending}
                      onClick={() =>
                        void run(async () => {
                          await setProductArchived(product.id, !product.archived);
                          return product.archived
                            ? `«${product.name}» vuelve al catálogo, oculta.`
                            : `«${product.name}» archivada.`;
                        })
                      }
                    >
                      {product.archived ? "Desarchivar" : "Archivar"}
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
