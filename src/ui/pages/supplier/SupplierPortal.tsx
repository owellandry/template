import { useEffect, useState, type FormEvent } from "react";
import { Link, Navigate, NavLink, Outlet, useNavigate, useOutletContext } from "react-router-dom";
import type { SupplierPortalGateway, SupplierSession } from "@/application/ports/supplier-portal";
import { brand, demoPassword } from "@/domain/shared/brand";
import { formatDate } from "@/domain/shared/text";
import { parseMoneyCents, type StockTarget } from "@/domain/supplier/stock-feed";
import type { PortalOrder } from "@/domain/supplier/supplier-portal";
import { DEMO_SUPPLIER_EMAIL } from "@/infrastructure/supplier-portal/demo-supplier-portal";
import { Field } from "@/ui/components/Field";
import { useTitle } from "@/ui/hooks/use-title";
import { useSupplierPortal } from "@/ui/hooks/use-supplier-portal";

type PortalContext = { gateway: SupplierPortalGateway; session: SupplierSession };

function usePortal(): PortalContext {
  return useOutletContext<PortalContext>();
}

/** Acceso separado del panel: misma Supabase Auth, pero solo entran cuentas vinculadas a un proveedor. */
export function SupplierLoginPage() {
  useTitle("Portal de proveedor");
  const gateway = useSupplierPortal();
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    if (!gateway) return;
    setPending(true);
    setError("");
    try {
      await gateway.signIn(email, password);
      navigate("/proveedor", { replace: true });
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "No pude entrar.");
      setPending(false);
    }
  }

  return (
    <main className="login" id="contenido">
      <form className="login-card" onSubmit={(event) => void onSubmit(event)}>
        <Link className="brand" to="/">
          {brand.name}
        </Link>
        <h1>Portal de proveedor</h1>
        <p className="muted">Actualiza tu stock, tus costes y tus plazos, y mira los pedidos que te tocan.</p>
        <Field label="Correo">
          <input type="email" value={email} onChange={(event) => setEmail(event.target.value)} required />
        </Field>
        <Field label="Clave">
          <input type="password" value={password} onChange={(event) => setPassword(event.target.value)} required />
        </Field>
        {gateway?.mode === "demo" ? (
          <p className="muted">
            Demo: usa <code>{DEMO_SUPPLIER_EMAIL}</code> y la clave <code>{demoPassword}</code>. Otros correos hay que vincularlos antes
            desde Proveedores, en el panel.
          </p>
        ) : null}
        {error ? <p className="form-error" role="alert">{error}</p> : null}
        <button className="btn solid" type="submit" disabled={pending || !gateway}>
          {pending ? "Entrando…" : "Entrar"}
        </button>
        <Link to="/">Volver a la tienda</Link>
      </form>
    </main>
  );
}

/** Guarda y marco del portal: sin sesión de proveedor, al acceso. */
export function SupplierGuard() {
  const gateway = useSupplierPortal();
  const navigate = useNavigate();
  const [session, setSession] = useState<SupplierSession | null | undefined>(undefined);

  useEffect(() => {
    if (!gateway) return;
    let live = true;
    void gateway.currentSession().then(
      (value) => live && setSession(value),
      () => live && setSession(null),
    );
    return () => {
      live = false;
    };
  }, [gateway]);

  if (!gateway || session === undefined) return <p className="boot" role="status">Abriendo el portal…</p>;
  if (!session) return <Navigate to="/proveedor/entrar" replace />;

  return (
    <div className="wrap page">
      <header className="doc-toolbar">
        <div>
          <p className="eyebrow">Portal de proveedor</p>
          <strong>{session.supplierName}</strong> <span className="muted">· {session.email}</span>
        </div>
        <nav aria-label="Secciones del portal" style={{ display: "flex", gap: 16, alignItems: "center" }}>
          <NavLink to="/proveedor" end>Stock</NavLink>
          <NavLink to="/proveedor/pedidos">Pedidos</NavLink>
          <button
            className="btn tiny light"
            type="button"
            onClick={() => void gateway.signOut().then(() => navigate("/proveedor/entrar", { replace: true }))}
          >
            Salir
          </button>
        </nav>
      </header>
      <main id="contenido" tabIndex={-1}>
        <Outlet context={{ gateway, session } satisfies PortalContext} />
      </main>
    </div>
  );
}

type Draft = { stock: string; cost: string; lead: string };

function draftOf(item: StockTarget): Draft {
  return {
    stock: item.stock === null ? "" : String(item.stock),
    cost: (item.costCents / 100).toFixed(2).replace(".", ","),
    lead: String(item.leadDays),
  };
}

function ItemRow({ item, onSave }: { item: StockTarget; onSave: (item: StockTarget, draft: Draft) => Promise<void> }) {
  const [draft, setDraft] = useState<Draft>(() => draftOf(item));
  const [state, setState] = useState<"" | "saving" | "saved" | string>("");
  const dirty = JSON.stringify(draft) !== JSON.stringify(draftOf(item));
  const key = `${item.kind}-${item.id}`;

  async function save() {
    setState("saving");
    try {
      await onSave(item, draft);
      setState("saved");
    } catch (caught) {
      setState(caught instanceof Error ? caught.message : "No pude guardar.");
    }
  }

  return (
    <tr>
      <td>
        {item.productName}
        {item.label ? <span className="muted"> · {item.label}</span> : null}
        <br />
        <span className="muted">{item.sku}</span>
      </td>
      <td>
        <input
          aria-label={`Stock de ${item.productName} ${item.label}`}
          id={`${key}-stock`}
          inputMode="numeric"
          size={5}
          value={draft.stock}
          onChange={(event) => setDraft({ ...draft, stock: event.target.value })}
        />
      </td>
      <td>
        <input
          aria-label={`Coste de ${item.productName} ${item.label}`}
          inputMode="decimal"
          size={7}
          value={draft.cost}
          onChange={(event) => setDraft({ ...draft, cost: event.target.value })}
        />
      </td>
      <td>
        <input
          aria-label={`Plazo en días de ${item.productName} ${item.label}`}
          inputMode="numeric"
          size={3}
          value={draft.lead}
          onChange={(event) => setDraft({ ...draft, lead: event.target.value })}
        />
      </td>
      <td>
        <button className="btn tiny solid" type="button" disabled={!dirty || state === "saving"} onClick={() => void save()}>
          {state === "saving" ? "Guardando…" : "Guardar"}
        </button>
        {state === "saved" && !dirty ? <span className="muted"> Guardado</span> : null}
        {state && state !== "saving" && state !== "saved" ? <span className="form-error" role="alert"> {state}</span> : null}
      </td>
    </tr>
  );
}

/** Piezas y variantes del proveedor: stock, coste y plazo. Los precios de venta no se ven ni se tocan. */
export function SupplierStockPage() {
  useTitle("Stock del proveedor");
  const { gateway } = usePortal();
  const [items, setItems] = useState<StockTarget[] | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let live = true;
    void gateway.listItems().then(
      (list) => live && setItems(list),
      (caught: unknown) => live && setError(caught instanceof Error ? caught.message : "No pude leer tus piezas."),
    );
    return () => {
      live = false;
    };
  }, [gateway]);

  async function save(item: StockTarget, draft: Draft) {
    const cost = parseMoneyCents(draft.cost);
    if (cost === null) throw new Error("El coste no es válido (por ejemplo 9,50).");
    await gateway.updateItem({
      kind: item.kind,
      id: item.id,
      stock: Number(draft.stock === "" ? Number.NaN : draft.stock),
      costCents: cost,
      leadDays: Number(draft.lead),
    });
    const fresh = await gateway.listItems();
    setItems(fresh);
  }

  return (
    <div className="stack">
      <h1>Tus piezas</h1>
      <p className="lede">
        Cambia el stock, tu coste y el plazo de entrega. En una variante, el plazo es el de toda la pieza. Los precios de venta los fija la tienda.
      </p>
      {error ? <p className="form-error" role="alert">{error}</p> : null}
      {items === null && !error ? <p className="muted">Cargando…</p> : null}
      {items && items.length === 0 ? <p className="muted">Todavía no tienes piezas en la tienda.</p> : null}
      {items && items.length > 0 ? (
        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead>
              <tr>
                <th scope="col">Pieza</th>
                <th scope="col">Stock</th>
                <th scope="col">Coste (€)</th>
                <th scope="col">Plazo (días)</th>
                <th scope="col">
                  <span className="sr-only">Acciones</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {items.map((item) => (
                <ItemRow key={`${item.kind}-${item.id}-${item.stock}-${item.costCents}-${item.leadDays}`} item={item} onSave={save} />
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
    </div>
  );
}

/** Pedidos con piezas del proveedor, ya pagados: destinatario y sus líneas, sin importes. */
export function SupplierOrdersPage() {
  useTitle("Pedidos del proveedor");
  const { gateway } = usePortal();
  const [orders, setOrders] = useState<PortalOrder[] | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let live = true;
    void gateway.listOrders().then(
      (list) => live && setOrders(list),
      (caught: unknown) => live && setError(caught instanceof Error ? caught.message : "No pude leer los pedidos."),
    );
    return () => {
      live = false;
    };
  }, [gateway]);

  return (
    <div className="stack">
      <h1>Pedidos para preparar</h1>
      <p className="lede">Solo ves tus líneas de cada pedido y la dirección de entrega.</p>
      {error ? <p className="form-error" role="alert">{error}</p> : null}
      {orders === null && !error ? <p className="muted">Cargando…</p> : null}
      {orders && orders.length === 0 ? <p className="muted">No hay pedidos pendientes para ti.</p> : null}
      {orders?.map((order) => (
        <article className="note-card stack" key={order.id}>
          <h2>
            {order.number} <span className="muted">· {formatDate(order.createdAt)} · {order.status.replace("_", " ")}</span>
          </h2>
          <p>
            {order.customerName}
            <br />
            {order.addressLine}, {order.postalCode} {order.city}, {order.country}
          </p>
          {order.notes ? <p>Nota del cliente: {order.notes}</p> : null}
          <ul>
            {order.items.map((item) => (
              <li key={item.id}>
                {item.qty} × {item.name}
                {item.variantLabel ? ` · ${item.variantLabel}` : ""} <span className="muted">({item.sku})</span>
              </li>
            ))}
          </ul>
        </article>
      ))}
    </div>
  );
}

