import { useEffect, useRef, useState, type FormEvent } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { Field } from "@/ui/components/Field";
import { motifLabel } from "@/ui/labels";
import { marginCents, marginPercent } from "@/domain/pricing/pricing";
import { useShop } from "@/application/shop/shop-context";
import { centsToInput, euros, eurosToCents } from "@/domain/shared/money";
import { useTitle } from "@/ui/hooks/use-title";
import { motifs, type Motif, type ProductInput, type SupplierStock } from "@/domain/product/product";
import { MAX_IMAGES, moveItem } from "@/domain/image/image";
import { safeImage } from "@/domain/shared/text";

type VariantDraft = {
  id?: string;
  size: string;
  color: string;
  supplierSku: string;
  price: string;
  cost: string;
  /** Vacío = sin control de stock. */
  stock: string;
};

function stockFromText(text: string): number | null {
  return text.trim() === "" ? null : Number(text);
}

const categories = ["Hogar", "Cocina", "Papelería", "Cuidado", "Bolsos", "Joyería", "Textil"];

type Draft = {
  supplierId: string;
  name: string;
  slug: string;
  description: string;
  category: string;
  images: string[];
  motif: Motif;
  swatch: string;
  supplierSku: string;
  price: string;
  cost: string;
  stock: string;
  variants: VariantDraft[];
  leadDays: number;
  supplierStock: SupplierStock;
  active: boolean;
  featured: boolean;
  /** Se conserva al guardar: archivar y desarchivar se hace desde el listado. */
  archived: boolean;
};

function blank(supplierId: string, leadDays: number): Draft {
  return {
    supplierId,
    name: "",
    slug: "",
    description: "",
    category: "Hogar",
    images: [],
    motif: "lamp",
    swatch: "#e7d2c3",
    supplierSku: "",
    price: "",
    cost: "",
    stock: "",
    variants: [],
    leadDays,
    supplierStock: "disponible",
    active: true,
    featured: false,
    archived: false,
  };
}

export function ProductFormPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { ready, products, suppliers, saveProduct, deleteProduct, uploadImage } = useShop();
  const [imageUrlText, setImageUrlText] = useState("");
  const [uploading, setUploading] = useState(false);
  const creating = id === "nueva";
  const [draft, setDraft] = useState<Draft | null>(null);
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const loadedFor = useRef<string | null>(null);
  useTitle(creating ? "Nueva pieza" : "Editar pieza");

  useEffect(() => {
    if (!ready) return;
    const key = creating ? "nueva" : (id ?? "");
    if (loadedFor.current === key) return;
    loadedFor.current = key;
    if (creating) {
      const supplier = suppliers.find((entry) => entry.active) ?? suppliers[0];
      setDraft(blank(supplier?.id ?? "", supplier?.leadDays ?? 5));
      return;
    }
    const product = products.find((entry) => entry.id === id);
    if (!product) {
      setDraft(null);
      return;
    }
    setDraft({
      supplierId: product.supplierId,
      name: product.name,
      slug: product.slug,
      description: product.description,
      category: product.category,
      images: product.images,
      motif: product.motif,
      swatch: product.swatch,
      supplierSku: product.supplierSku,
      price: centsToInput(product.priceCents),
      cost: centsToInput(product.costCents),
      stock: product.stock === null ? "" : String(product.stock),
      variants: product.variants.map((variant) => ({
        id: variant.id,
        size: variant.size,
        color: variant.color,
        supplierSku: variant.supplierSku,
        price: centsToInput(variant.priceCents),
        cost: centsToInput(variant.costCents),
        stock: variant.stock === null ? "" : String(variant.stock),
      })),
      leadDays: product.leadDays,
      supplierStock: product.supplierStock,
      active: product.active,
      featured: product.featured,
      archived: product.archived === true,
    });
  }, [ready, creating, id, products, suppliers]);

  if (!ready || (creating && !draft)) return <p className="muted">Cargando la ficha…</p>;
  if (!draft) {
    return (
      <div className="page">
        <h1>Esa pieza no está.</h1>
        <Link to="/admin/productos">Volver</Link>
      </div>
    );
  }

  const priceCents = /^\d/.test(draft.price) ? safeCents(draft.price) : 0;
  const costCents = /^\d/.test(draft.cost) ? safeCents(draft.cost) : 0;

  function patch(partial: Partial<Draft>) {
    setDraft((current) => (current ? { ...current, ...partial } : current));
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    if (!draft) return;
    setPending(true);
    setError("");
    try {
      const input: ProductInput = {
        id: creating ? undefined : id,
        supplierId: draft.supplierId,
        name: draft.name,
        slug: draft.slug,
        description: draft.description,
        category: draft.category,
        imageUrl: draft.images[0] ?? "",
        images: draft.images,
        motif: draft.motif,
        swatch: draft.swatch,
        supplierSku: draft.supplierSku,
        priceCents: eurosToCents(draft.price),
        costCents: eurosToCents(draft.cost),
        stock: stockFromText(draft.stock),
        variants: draft.variants.map((variant) => ({
          id: variant.id,
          size: variant.size,
          color: variant.color,
          supplierSku: variant.supplierSku,
          priceCents: eurosToCents(variant.price),
          costCents: eurosToCents(variant.cost),
          stock: stockFromText(variant.stock),
        })),
        leadDays: Number(draft.leadDays),
        supplierStock: draft.supplierStock,
        active: draft.active,
        featured: draft.featured,
        archived: draft.archived,
      };
      await saveProduct(input);
      navigate("/admin/productos");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "No pude guardar la pieza.");
      setPending(false);
    }
  }

  async function onFiles(files: FileList | null) {
    if (!files || files.length === 0 || !draft) return;
    setUploading(true);
    setError("");
    try {
      const added: string[] = [];
      for (const file of Array.from(files)) {
        if (draft.images.length + added.length >= MAX_IMAGES) throw new Error(`Máximo ${MAX_IMAGES} fotos por pieza.`);
        added.push(await uploadImage(file));
      }
      patch({ images: [...draft.images, ...added] });
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "No pude subir la foto.");
    } finally {
      setUploading(false);
    }
  }

  function addImageUrl() {
    if (!draft) return;
    const clean = safeImage(imageUrlText);
    if (!clean) {
      setError("La foto tiene que ser una URL http o https.");
      return;
    }
    if (draft.images.length >= MAX_IMAGES) {
      setError(`Máximo ${MAX_IMAGES} fotos por pieza.`);
      return;
    }
    setError("");
    patch({ images: [...draft.images, clean] });
    setImageUrlText("");
  }

  function patchVariant(index: number, partial: Partial<VariantDraft>) {
    setDraft((current) =>
      current
        ? { ...current, variants: current.variants.map((variant, i) => (i === index ? { ...variant, ...partial } : variant)) }
        : current,
    );
  }

  async function onDelete() {
    if (!id || creating) return;
    setPending(true);
    setError("");
    try {
      await deleteProduct(id);
      navigate("/admin/productos");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "No pude borrar la pieza.");
      setPending(false);
    }
  }

  return (
    <form className="page form-page" onSubmit={(event) => void onSubmit(event)}>
      <p className="eyebrow">{creating ? "Nueva" : "Editar"}</p>
      <h1>{creating ? "Nueva pieza" : draft.name || "Pieza"}</h1>
      <div className="two">
        <Field label="Nombre">
          <input value={draft.name} onChange={(event) => patch({ name: event.target.value })} required />
        </Field>
        <Field label="Enlace, si quieres uno concreto">
          <input value={draft.slug} onChange={(event) => patch({ slug: event.target.value })} placeholder="lampara-de-mesa" />
        </Field>
      </div>
      <Field label="Descripción">
        <textarea value={draft.description} onChange={(event) => patch({ description: event.target.value })} required />
      </Field>
      <div className="two">
        <Field label="Categoría">
          <input
            list="categorias"
            value={draft.category}
            onChange={(event) => patch({ category: event.target.value })}
            required
          />
          <datalist id="categorias">
            {categories.map((category) => (
              <option key={category} value={category} />
            ))}
          </datalist>
        </Field>
        <Field label="Proveedor">
          <select
            value={draft.supplierId}
            onChange={(event) => {
              const supplier = suppliers.find((entry) => entry.id === event.target.value);
              patch({ supplierId: event.target.value, leadDays: supplier?.leadDays ?? draft.leadDays });
            }}
          >
            {suppliers.map((supplier) => (
              <option key={supplier.id} value={supplier.id}>
                {supplier.name}
                {supplier.active ? "" : " (archivado)"}
              </option>
            ))}
          </select>
        </Field>
      </div>
      <div className="two">
        <Field label="SKU del proveedor">
          <input value={draft.supplierSku} onChange={(event) => patch({ supplierSku: event.target.value })} required />
        </Field>
        <Field label="Días hasta que llega">
          <input
            type="number"
            min={1}
            max={90}
            value={draft.leadDays}
            onChange={(event) => patch({ leadDays: Number(event.target.value) })}
          />
        </Field>
      </div>
      <div className="two">
        <Field label="Precio de venta (€)">
          <input inputMode="decimal" value={draft.price} onChange={(event) => patch({ price: event.target.value })} required />
        </Field>
        <Field label="Coste del proveedor (€)">
          <input inputMode="decimal" value={draft.cost} onChange={(event) => patch({ cost: event.target.value })} required />
        </Field>
      </div>
      <p className="muted">
        Margen {euros(marginCents(priceCents, costCents))} · {marginPercent(priceCents, costCents)}%. El cliente no ve el coste.
      </p>
      <div className="two">
        <Field label="Stock en el taller">
          <select
            value={draft.supplierStock}
            onChange={(event) => patch({ supplierStock: event.target.value as SupplierStock })}
          >
            <option value="disponible">En el taller</option>
            <option value="bajo">Quedan pocas</option>
            <option value="agotado">Agotado</option>
          </select>
        </Field>
        <Field label="Dibujo">
          <select value={draft.motif} onChange={(event) => patch({ motif: event.target.value as Motif })}>
            {motifs.map((motif) => (
              <option key={motif} value={motif}>
                {motifLabel[motif]}
              </option>
            ))}
          </select>
        </Field>
      </div>
      <div className="two">
        <Field label="Color">
          <input type="color" value={draft.swatch} onChange={(event) => patch({ swatch: event.target.value })} />
        </Field>
        <Field label="Stock en tienda (vacío = sin control)">
          <input
            type="number"
            min={0}
            value={draft.stock}
            disabled={draft.variants.length > 0}
            onChange={(event) => patch({ stock: event.target.value })}
          />
        </Field>
      </div>
      <p className="muted">
        Con stock, cada pedido descuenta unidades y no se vende más de lo que hay. Al cancelar un pedido se devuelven.
        {draft.variants.length > 0 ? " Con variantes, el stock se lleva en cada una." : ""}
      </p>

      <section className="form-section">
        <h2>Fotos</h2>
        <p className="muted">La primera es la portada. Hasta {MAX_IMAGES}.</p>
        {draft.images.length > 0 ? (
          <ul className="image-editor">
            {draft.images.map((image, index) => (
              <li key={image}>
                <img src={safeImage(image) ?? ""} alt="" />
                <span className="grow">{index === 0 ? "Portada · " : ""}{image.startsWith("data:") ? "Foto subida" : image}</span>
                <button className="btn tiny" type="button" disabled={index === 0} onClick={() => patch({ images: moveItem(draft.images, index, -1) })} aria-label="Subir foto">
                  ↑
                </button>
                <button className="btn tiny" type="button" disabled={index === draft.images.length - 1} onClick={() => patch({ images: moveItem(draft.images, index, 1) })} aria-label="Bajar foto">
                  ↓
                </button>
                <button className="btn tiny danger" type="button" onClick={() => patch({ images: draft.images.filter((_, i) => i !== index) })}>
                  Quitar
                </button>
              </li>
            ))}
          </ul>
        ) : null}
        <div className="two">
          <Field label="Subir fotos">
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp,image/gif"
              multiple
              disabled={uploading || draft.images.length >= MAX_IMAGES}
              onChange={(event) => {
                void onFiles(event.target.files);
                event.target.value = "";
              }}
            />
          </Field>
          <Field label="O pega una URL http o https">
            <input
              value={imageUrlText}
              onChange={(event) => setImageUrlText(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  event.preventDefault();
                  addImageUrl();
                }
              }}
            />
          </Field>
        </div>
        <button className="btn tiny" type="button" onClick={addImageUrl} disabled={!imageUrlText.trim()}>
          Añadir URL
        </button>
        {uploading ? <p className="muted">Subiendo…</p> : null}
      </section>

      <section className="form-section">
        <h2>Variantes</h2>
        <p className="muted">
          Talla y color con precio y stock propios. Sin variantes, la pieza se vende tal cual. Con variantes, el precio
          de la ficha es el de la más barata.
        </p>
        {draft.variants.map((variant, index) => (
          <div className="variant-row" key={variant.id ?? `nueva-${index}`}>
            <Field label="Talla">
              <input value={variant.size} onChange={(event) => patchVariant(index, { size: event.target.value })} />
            </Field>
            <Field label="Color">
              <input value={variant.color} onChange={(event) => patchVariant(index, { color: event.target.value })} />
            </Field>
            <Field label="SKU">
              <input value={variant.supplierSku} onChange={(event) => patchVariant(index, { supplierSku: event.target.value })} />
            </Field>
            <Field label="Precio (€)">
              <input inputMode="decimal" value={variant.price} onChange={(event) => patchVariant(index, { price: event.target.value })} required />
            </Field>
            <Field label="Coste (€)">
              <input inputMode="decimal" value={variant.cost} onChange={(event) => patchVariant(index, { cost: event.target.value })} required />
            </Field>
            <Field label="Stock">
              <input type="number" min={0} value={variant.stock} onChange={(event) => patchVariant(index, { stock: event.target.value })} />
            </Field>
            <button
              className="btn tiny danger"
              type="button"
              onClick={() => patch({ variants: draft.variants.filter((_, i) => i !== index) })}
            >
              Quitar
            </button>
          </div>
        ))}
        <button
          className="btn"
          type="button"
          onClick={() =>
            patch({
              variants: [
                ...draft.variants,
                { size: "", color: "", supplierSku: "", price: draft.price, cost: draft.cost, stock: "" },
              ],
            })
          }
        >
          Añadir variante
        </button>
      </section>
      <label className="check">
        <input type="checkbox" checked={draft.active} onChange={(event) => patch({ active: event.target.checked })} />
        Visible en la tienda
      </label>
      <label className="check">
        <input type="checkbox" checked={draft.featured} onChange={(event) => patch({ featured: event.target.checked })} />
        Destacada en la portada
      </label>
      {error ? <p className="form-error" role="alert">{error}</p> : null}
      <div className="hero-actions">
        <button className="btn solid" type="submit" disabled={pending}>
          {pending ? "Guardando…" : "Guardar"}
        </button>
        <Link className="btn" to="/admin/productos">
          Cancelar
        </Link>
        {!creating ? (
          confirmDelete ? (
            <button className="btn danger" type="button" onClick={() => void onDelete()}>
              Confirmar borrado
            </button>
          ) : (
            <button className="btn danger" type="button" onClick={() => setConfirmDelete(true)}>
              Borrar
            </button>
          )
        ) : null}
      </div>
    </form>
  );
}

function safeCents(value: string): number {
  try {
    return eurosToCents(value);
  } catch {
    return 0;
  }
}
