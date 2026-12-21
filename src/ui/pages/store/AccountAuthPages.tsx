import { useState, type FormEvent, type ReactNode } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { useCustomer } from "@/application/customer/customer-context";
import { useShop } from "@/application/shop/shop-context";
import { Field } from "@/ui/components/Field";
import { useTitle } from "@/ui/hooks/use-title";
import { t } from "@/ui/i18n/i18n";

function Shell({ title, intro, children }: { title: string; intro?: string; children: ReactNode }) {
  return (
    <div className="wrap page narrow">
      <h1 tabIndex={-1}>{title}</h1>
      {intro ? <p className="lede">{intro}</p> : null}
      {children}
    </div>
  );
}

function Feedback({ error, notice }: { error: string; notice?: string }) {
  return (
    <>
      {error ? (
        <p className="form-error" role="alert">
          {error}
        </p>
      ) : null}
      {notice ? <p role="status">{notice}</p> : null}
    </>
  );
}

function useSubmit() {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  async function run(action: () => Promise<void>) {
    setPending(true);
    setError("");
    try {
      await action();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "");
    } finally {
      setPending(false);
    }
  }
  return { pending, error, run };
}

/** /cuenta/entrar: acceso de cliente. El panel tiene su propia entrada (/admin/entrar). */
export function CustomerLoginPage() {
  useTitle(t("account.login.title"));
  const { mode } = useShop();
  const { session, signIn } = useCustomer();
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const { pending, error, run } = useSubmit();
  if (session) return <Navigate to="/cuenta" replace />;

  return (
    <Shell title={t("account.login.title")} intro={t("account.login.intro")}>
      <form
        className="stack"
        onSubmit={(event: FormEvent) => {
          event.preventDefault();
          void run(async () => {
            await signIn(email, password);
            navigate("/cuenta", { replace: true });
          });
        }}
      >
        <Field label={t("account.field.email")}>
          <input type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} required />
        </Field>
        <Field label={t("account.field.password")}>
          <input
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            required
          />
        </Field>
        {mode === "demo" ? <p className="muted">{t("account.auth.demoNote")}</p> : null}
        <Feedback error={error} />
        <button className="btn solid" type="submit" disabled={pending}>
          {pending ? t("account.login.pending") : t("account.login.submit")}
        </button>
      </form>
      <p>
        <Link to="/cuenta/recuperar">{t("account.login.forgot")}</Link>
        {" · "}
        <Link to="/cuenta/registro">{t("account.login.register")}</Link>
        {" · "}
        <Link to="/pago">{t("account.login.guest")}</Link>
      </p>
      <p className="muted">
        {t("account.login.adminHint")} <Link to="/admin/entrar">{t("account.login.adminLink")}</Link>
      </p>
    </Shell>
  );
}

/** /cuenta/registro */
export function CustomerRegisterPage() {
  useTitle(t("account.register.title"));
  const { mode } = useShop();
  const { session, register } = useCustomer();
  const navigate = useNavigate();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [notice, setNotice] = useState("");
  const { pending, error, run } = useSubmit();
  if (session && !notice) return <Navigate to="/cuenta" replace />;

  return (
    <Shell title={t("account.register.title")} intro={t("account.register.intro")}>
      <form
        className="stack"
        onSubmit={(event: FormEvent) => {
          event.preventDefault();
          void run(async () => {
            const result = await register({ name, email, password });
            if (result.needsConfirmation) setNotice(t("account.register.confirm"));
            else navigate("/cuenta", { replace: true });
          });
        }}
      >
        <Field label={t("account.field.name")}>
          <input autoComplete="name" value={name} onChange={(event) => setName(event.target.value)} required />
        </Field>
        <Field label={t("account.field.email")}>
          <input type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} required />
        </Field>
        <Field label={t("account.field.password")}>
          <input
            type="password"
            autoComplete="new-password"
            minLength={8}
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            required
          />
        </Field>
        {mode === "demo" ? <p className="muted">{t("account.auth.demoNote")}</p> : null}
        <Feedback error={error} notice={notice} />
        <button className="btn solid" type="submit" disabled={pending}>
          {pending ? t("account.register.pending") : t("account.register.submit")}
        </button>
      </form>
      <p>
        <Link to="/cuenta/entrar">{t("account.register.hasAccount")}</Link>
      </p>
    </Shell>
  );
}

/** /cuenta/recuperar */
export function CustomerForgotPage() {
  useTitle(t("account.forgot.title"));
  const { mode } = useShop();
  const { requestPasswordReset } = useCustomer();
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const { pending, error, run } = useSubmit();

  return (
    <Shell title={t("account.forgot.title")} intro={t("account.forgot.intro")}>
      <form
        className="stack"
        onSubmit={(event: FormEvent) => {
          event.preventDefault();
          void run(async () => {
            await requestPasswordReset(email);
            setSent(true);
          });
        }}
      >
        <Field label={t("account.field.email")}>
          <input type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} required />
        </Field>
        <Feedback error={error} notice={sent ? t("account.forgot.sent") : ""} />
        {sent && mode === "demo" ? (
          <p>
            {t("account.forgot.demoNext")} <Link to="/cuenta/restablecer">{t("account.forgot.continue")}</Link>
          </p>
        ) : null}
        <button className="btn solid" type="submit" disabled={pending}>
          {t("account.forgot.submit")}
        </button>
      </form>
      <p>
        <Link to="/cuenta/entrar">{t("account.back")}</Link>
      </p>
    </Shell>
  );
}

/** /cuenta/restablecer: destino del enlace del correo de recuperación. */
export function CustomerResetPage() {
  useTitle(t("account.reset.title"));
  const { updatePassword } = useCustomer();
  const [password, setPassword] = useState("");
  const [done, setDone] = useState(false);
  const { pending, error, run } = useSubmit();

  return (
    <Shell title={t("account.reset.title")}>
      <form
        className="stack"
        onSubmit={(event: FormEvent) => {
          event.preventDefault();
          void run(async () => {
            await updatePassword(password);
            setDone(true);
          });
        }}
      >
        <Field label={t("account.field.newPassword")}>
          <input
            type="password"
            autoComplete="new-password"
            minLength={8}
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            required
          />
        </Field>
        <Feedback error={error} notice={done ? t("account.reset.done") : ""} />
        <button className="btn solid" type="submit" disabled={pending}>
          {t("account.reset.submit")}
        </button>
      </form>
      <p>
        <Link to={done ? "/cuenta" : "/cuenta/entrar"}>{done ? t("account.title") : t("account.back")}</Link>
      </p>
    </Shell>
  );
}
