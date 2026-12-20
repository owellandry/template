import { useEffect, useRef, useState, type FormEvent } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { Field } from "@/ui/components/Field";
import { motifLabel } from "@/ui/labels";
import { marginCents, marginPercent } from "@/domain/pricing/pricing";
import { useShop } from "@/application/shop/shop-context";
import { centsToInput, euros, eurosToCents } from "@/domain/shared/money";
import { useTitle } from "@/ui/hooks/use-title";
import { motifs, type Motif, type ProductInput, type SupplierStock } from "@/domain/product/product";

const categories = ["Hogar", "Cocina", "Papelería", "Cuidado", "Bolsos", "Joyería", "Textil"];

type Draft = {
  supplierId: string;
  name: string;
  slug: string;
  description: string;
  category: string;
  imageUrl: string;
  motif: Motif;
  swatch: string;
  supplierSku: string;
  price: string;
  cost: string;
  leadDays: number;
  supplierStock: SupplierStock;
  active: boolean;
  featured: boolean;
};

function blank(supplierId: string, leadDays: number): Draft {
  return {
    supplierId,
    name: "",
    slug: "",
    description: "",
    category: "Hogar",
    imageUrl: "",
    motif: "lamp",
    swatch: "#e7d2c3",
    supplierSku: "",
    price: "",
    cost: "",
    leadDays,
    supplierStock: "disponible",
    active: true,
    featured: false,
  };
}

export function ProductFormPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { ready, products, suppliers, saveProduct, deleteProduct } = useShop();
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
      imageUrl: product.imageUrl,
      motif: product.motif,
      swatch: product.swatch,
      supplierSku: product.supplierSku,
      price: centsToInput(product.priceCents),
      cost: centsToInput(product.costCents),
      leadDays: product.leadDays,
      supplierStock: product.supplierStock,
      active: product.active,
      featured: product.featured,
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
        imageUrl: draft.imageUrl,
        motif: draft.motif,
        swatch: draft.swatch,
        supplierSku: draft.supplierSku,
        priceCents: eurosToCents(draft.price),
        costCents: eurosToCents(draft.cost),
        leadDays: Number(draft.leadDays),
        supplierStock: draft.supplierStock,
        active: draft.active,
        featured: draft.featured,
      };
      await saveProduct(input);
      navigate("/admin/productos");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "No pude guardar la pieza.");
      setPending(false);
    }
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
        <Field label="Foto (URL http o https), si ya tienes una">
          <input value={draft.imageUrl} onChange={(event) => patch({ imageUrl: event.target.value })} />
        </Field>
      </div>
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
