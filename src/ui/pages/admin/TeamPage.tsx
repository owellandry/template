import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Field } from "@/ui/components/Field";
import { useShop } from "@/application/shop/shop-context";
import { formatDate } from "@/domain/shared/text";
import { roleLabels, type AdminRole, type TeamMember, type UserRole } from "@/domain/team/roles";
import { useTitle } from "@/ui/hooks/use-title";

export function TeamPage() {
  useTitle("Equipo");
  const { mode, role, email, loadTeam, changeRole, promoteByEmail } = useShop();
  const isSuper = role === "super_admin";
  const [members, setMembers] = useState<TeamMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [newEmail, setNewEmail] = useState("");
  const [newRole, setNewRole] = useState<AdminRole>("admin");
  const [pending, setPending] = useState(false);

  const reload = useCallback(async () => {
    try {
      setMembers(await loadTeam());
      setError("");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "No pude cargar el equipo.");
    } finally {
      setLoading(false);
    }
  }, [loadTeam]);

  useEffect(() => {
    void reload();
  }, [reload]);

  async function change(member: TeamMember, next: UserRole) {
    if (next === member.role) return;
    if (next === "customer" && !window.confirm(`${member.email} dejará de poder entrar al panel. ¿Seguro?`)) return;
    setPending(true);
    setError("");
    setMessage("");
    try {
      await changeRole(member.id, next);
      setMessage(`${member.email} ahora es ${roleLabels[next].toLowerCase()}.`);
      await reload();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "No pude cambiar el rol.");
    } finally {
      setPending(false);
    }
  }

  async function promote(event: FormEvent) {
    event.preventDefault();
    setPending(true);
    setError("");
    setMessage("");
    try {
      const member = await promoteByEmail(newEmail, newRole);
      setMessage(`${member.email} ahora es ${roleLabels[member.role].toLowerCase()}.`);
      setNewEmail("");
      await reload();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "No pude dar el rol.");
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="page">
      <div className="admin-wrap">
        <div className="admin-page-header">
          <div>
            <p className="eyebrow">Acceso</p>
            <h1>Equipo</h1>
          </div>
        </div>
        {mode === "demo" ? (
          <p className="setup-note">Demo: este equipo es simulado y se guarda solo en este navegador.</p>
        ) : null}
        {!isSuper ? <p className="muted">Solo un super admin puede cambiar roles. Aquí ves quién tiene acceso.</p> : null}
        {error ? <p className="form-error" role="alert">{error}</p> : null}
        {message ? <p className="coupon-ok" role="status">{message}</p> : null}

        <section className="form-section">
          <h2>Quién entra al panel</h2>
          {loading ? (
            <p className="muted">Cargando…</p>
          ) : members.length === 0 ? (
            <p className="empty">No hay administradores.</p>
          ) : (
            <div className="admin-table-wrap">
              <table className="admin-table">
                <caption className="sr-only">Administradores y su rol</caption>
                <thead>
                  <tr>
                    <th scope="col">Correo</th>
                    <th scope="col">Rol</th>
                    <th scope="col">Desde</th>
                  </tr>
                </thead>
                <tbody>
                  {members.map((member) => (
                    <tr key={member.id}>
                      <th scope="row">
                        {member.email}
                        {member.email.toLowerCase() === (email ?? "").toLowerCase() ? <span className="muted"> (tú)</span> : null}
                      </th>
                      <td>
                        {isSuper ? (
                          <select
                            aria-label={`Rol de ${member.email}`}
                            value={member.role}
                            disabled={pending}
                            onChange={(event) => void change(member, event.target.value as UserRole)}
                          >
                            <option value="super_admin">{roleLabels.super_admin}</option>
                            <option value="admin">{roleLabels.admin}</option>
                            <option value="customer">Quitar acceso (cliente)</option>
                          </select>
                        ) : (
                          roleLabels[member.role]
                        )}
                      </td>
                      <td>{formatDate(member.createdAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <p className="muted">
            Super admin: gestiona el equipo y los ajustes. Admin: gestiona la tienda pero no cambia roles. Siempre tiene que quedar un super admin.
          </p>
        </section>

        {isSuper ? (
          <form className="form-section stack" onSubmit={(event) => void promote(event)}>
            <h2>Dar acceso por correo</h2>
            <p className="muted">
              La persona tiene que tener ya una cuenta: créala en Supabase (Authentication → Users) o que se registre como cliente en la tienda.
              Aquí solo se le da el rol.
            </p>
            <div className="two">
              <Field label="Correo de la cuenta">
                <input type="email" required value={newEmail} onChange={(event) => setNewEmail(event.target.value)} />
              </Field>
              <Field label="Rol">
                <select value={newRole} onChange={(event) => setNewRole(event.target.value as AdminRole)}>
                  <option value="admin">{roleLabels.admin}</option>
                  <option value="super_admin">{roleLabels.super_admin}</option>
                </select>
              </Field>
            </div>
            <div className="hero-actions">
              <button className="btn solid" type="submit" disabled={pending || !newEmail.trim()}>
                Dar acceso
              </button>
            </div>
          </form>
        ) : null}
      </div>
    </div>
  );
}
