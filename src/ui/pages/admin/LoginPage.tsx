import { useState, type FormEvent } from "react";
import { Link, Navigate } from "react-router-dom";
import { Field } from "@/ui/components/Field";
import { brand, demoPassword } from "@/domain/shared/brand";
import { useShop } from "@/application/shop/shop-context";
import { useTitle } from "@/ui/hooks/use-title";

export function LoginPage() {
  useTitle("Entrar");
  const { ready, isAdmin, mode, signIn } = useShop();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  if (ready && isAdmin) return <Navigate to="/admin" replace />;

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setPending(true);
    setError("");
    try {
      await signIn(email, password);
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
        <h1>El panel</h1>
        <p className="muted">Pedidos, piezas y lo que hay que mandar a cada taller.</p>
        <Field label="Correo">
          <input type="email" value={email} onChange={(event) => setEmail(event.target.value)} required />
        </Field>
        <Field label="Clave">
          <input type="password" value={password} onChange={(event) => setPassword(event.target.value)} required />
        </Field>
        {mode === "demo" ? (
          <p className="muted">
            Demo: cualquier correo y la clave <code>{demoPassword}</code>.
          </p>
        ) : null}
        {error ? <p className="form-error" role="alert">{error}</p> : null}
        <button className="btn solid" type="submit" disabled={pending || !ready}>
          {pending ? "Entrando…" : "Entrar"}
        </button>
        <Link to="/">Volver a la tienda</Link>
      </form>
    </main>
  );
}
