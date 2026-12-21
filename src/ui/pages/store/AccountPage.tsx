import { useEffect, useState, type FormEvent } from "react";
import { Link, Navigate } from "react-router-dom";
import { useCustomer } from "@/application/customer/customer-context";
import { checkAddress, emptyAddress, type AccountOrder, type Address, type AddressInput } from "@/domain/customer/customer";
import { euros } from "@/domain/shared/money";
import { formatDate } from "@/domain/shared/text";
import { Field } from "@/ui/components/Field";
import { useTitle } from "@/ui/hooks/use-title";
import { t } from "@/ui/i18n/i18n";
import { paymentLabel, statusMeta } from "@/ui/labels";

function ProfileForm() {
  const { session, updateProfile, updatePassword } = useCustomer();
  const [name, setName] = useState(session?.name ?? "");
  const [phone, setPhone] = useState(session?.phone ?? "");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function save(event: FormEvent) {
    event.preventDefault();
    setError("");
    setMessage("");
    try {
      await updateProfile({ name, phone });
      if (password) {
        await updatePassword(password);
        setPassword("");
        setMessage(t("account.data.passwordDone"));
      } else {
        setMessage(t("account.data.saved"));
      }
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "");
    }
  }

  return (
    <section aria-labelledby="cuenta-datos">
      <h2 id="cuenta-datos">{t("account.data.title")}</h2>
      <form className="stack" onSubmit={(event) => void save(event)}>
        <Field label={t("account.field.name")}>
          <input autoComplete="name" value={name} onChange={(event) => setName(event.target.value)} required />
        </Field>
        <Field label={t("account.field.email")}>
          <input type="email" value={session?.email ?? ""} readOnly autoComplete="email" />
        </Field>
        <Field label={t("account.field.phone")}>
          <input type="tel" autoComplete="tel" value={phone} onChange={(event) => setPhone(event.target.value)} />
        </Field>
        <Field label={t("account.data.password")}>
          <input
            type="password"
            autoComplete="new-password"
            minLength={8}
            value={password}
            onChange={(event) => setPassword(event.target.value)}
          />
        </Field>
        {error ? (
          <p className="form-error" role="alert">
            {error}
          </p>
        ) : null}
        {message ? <p role="status">{message}</p> : null}
        <button className="btn solid" type="submit">
          {t("account.data.save")}
        </button>
      </form>
    </section>
  );
}

function AddressForm({ initial, onDone }: { initial: AddressInput; onDone: () => void }) {
  const { saveAddress } = useCustomer();
  const [form, setForm] = useState<AddressInput>(initial);
  const [error, setError] = useState("");
  const set = <K extends keyof AddressInput>(key: K, value: AddressInput[K]) => setForm((current) => ({ ...current, [key]: value }));

  async function submit(event: FormEvent) {
    event.preventDefault();
    const checked = checkAddress(form);
    if (!checked.ok) {
      setError(checked.message);
      return;
    }
    try {
      await saveAddress(checked.address);
      onDone();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "");
    }
  }

  return (
    <form className="stack note-card" onSubmit={(event) => void submit(event)}>
      <Field label={t("account.addresses.label")}>
        <input value={form.label} onChange={(event) => set("label", event.target.value)} />
      </Field>
      <Field label={t("account.addresses.fullName")}>
        <input autoComplete="name" value={form.fullName} onChange={(event) => set("fullName", event.target.value)} required />
      </Field>
      <Field label={t("account.field.phone")}>
        <input type="tel" autoComplete="tel" value={form.phone} onChange={(event) => set("phone", event.target.value)} />
      </Field>
      <Field label={t("account.addresses.line")}>
        <input
          autoComplete="street-address"
          value={form.addressLine}
          onChange={(event) => set("addressLine", event.target.value)}
          required
        />
      </Field>
      <div className="two">
        <Field label={t("account.addresses.postal")}>
          <input
            autoComplete="postal-code"
            value={form.postalCode}
            onChange={(event) => set("postalCode", event.target.value)}
            required
          />
        </Field>
        <Field label={t("account.addresses.city")}>
          <input autoComplete="address-level2" value={form.city} onChange={(event) => set("city", event.target.value)} required />
        </Field>
      </div>
      <Field label={t("account.addresses.country")}>
        <input autoComplete="country-name" value={form.country} onChange={(event) => set("country", event.target.value)} required />
      </Field>
      <label className="check">
        <input type="checkbox" checked={form.isDefault} onChange={(event) => set("isDefault", event.target.checked)} />
        <span>{t("account.addresses.makeDefault")}</span>
      </label>
      {error ? (
        <p className="form-error" role="alert">
          {error}
        </p>
      ) : null}
      <div className="row">
        <button className="btn solid" type="submit">
          {t("account.addresses.save")}
        </button>
        <button className="btn" type="button" onClick={onDone}>
          {t("account.addresses.cancel")}
        </button>
      </div>
    </form>
  );
}

function Addresses() {
  const { addresses, removeAddress } = useCustomer();
  const [editing, setEditing] = useState<AddressInput | null>(null);
  const [error, setError] = useState("");

  async function remove(address: Address) {
    setError("");
    try {
      await removeAddress(address.id);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "");
    }
  }

  return (
    <section aria-labelledby="cuenta-direcciones">
      <h2 id="cuenta-direcciones">{t("account.addresses.title")}</h2>
      {addresses.length === 0 && !editing ? <p className="muted">{t("account.addresses.empty")}</p> : null}
      <ul className="plain-list">
        {addresses.map((address) => (
          <li key={address.id}>
            <span>
              <strong>{address.label}</strong>
              {address.isDefault ? ` · ${t("account.addresses.default")}` : ""}
              <br />
              {address.fullName}, {address.addressLine}, {address.postalCode} {address.city}, {address.country}
            </span>
            <span className="row">
              <button className="link-btn" type="button" onClick={() => setEditing(address)}>
                {t("account.addresses.edit")}
                <span className="sr-only"> {address.label}</span>
              </button>
              <button className="link-btn" type="button" onClick={() => void remove(address)}>
                {t("account.addresses.remove")}
                <span className="sr-only"> {address.label}</span>
              </button>
            </span>
          </li>
        ))}
      </ul>
      {error ? (
        <p className="form-error" role="alert">
          {error}
        </p>
      ) : null}
      {editing ? (
        <AddressForm initial={editing} onDone={() => setEditing(null)} />
      ) : (
        <button className="btn" type="button" onClick={() => setEditing(emptyAddress())}>
          {t("account.addresses.add")}
        </button>
      )}
    </section>
  );
}

function Orders() {
  const { loadOrders } = useCustomer();
  const [orders, setOrders] = useState<AccountOrder[] | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let live = true;
    loadOrders()
      .then((next) => live && setOrders(next))
      .catch(() => live && setError(t("account.orders.error")));
    return () => {
      live = false;
    };
  }, [loadOrders]);

  return (
    <section aria-labelledby="cuenta-pedidos">
      <h2 id="cuenta-pedidos">{t("account.orders.title")}</h2>
      {error ? (
        <p className="form-error" role="alert">
          {error}
        </p>
      ) : null}
      {orders && orders.length === 0 ? <p className="muted">{t("account.orders.empty")}</p> : null}
      <ul className="plain-list">
        {(orders ?? []).map((order) => (
          <li key={order.number}>
            <span>
              <strong>{order.number}</strong> · {formatDate(order.createdAt)} · {statusMeta[order.status].label}
              <br />
              {order.items.map((item) => `${item.name}${item.variantLabel ? ` (${item.variantLabel})` : ""} × ${item.qty}`).join(", ")}
              <br />
              {paymentLabel[order.paymentMethod]} · {t("account.orders.total")} {euros(order.totalCents)}
            </span>
            <Link to="/seguimiento">{t("account.orders.detail")}</Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** /cuenta: datos, direcciones guardadas e historial de pedidos. */
export function AccountPage() {
  useTitle(t("account.title"));
  const { ready, session, signOut } = useCustomer();
  if (!ready) return <p className="boot" role="status">{t("account.loading")}</p>;
  if (!session) return <Navigate to="/cuenta/entrar" replace />;

  return (
    <div className="wrap page narrow">
      <div className="section-head">
        <div>
          <p className="eyebrow">{t("account.title")}</p>
          <h1 tabIndex={-1}>{t("account.hello", { name: session.name || session.email })}</h1>
        </div>
        <button className="btn" type="button" onClick={() => void signOut()}>
          {t("account.signOut")}
        </button>
      </div>
      <div className="stack">
        <Orders />
        <Addresses />
        <ProfileForm />
      </div>
    </div>
  );
}
