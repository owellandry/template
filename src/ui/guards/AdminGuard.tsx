import { Navigate } from "react-router-dom";
import { useShop } from "@/application/shop/shop-context";
import { AdminShell } from "@/ui/layouts/AdminShell";

export function AdminGuard() {
  const { ready, isAdmin } = useShop();
  if (!ready) return <p className="boot">Abriendo el panel…</p>;
  if (!isAdmin) return <Navigate to="/admin/entrar" replace />;
  return <AdminShell />;
}
