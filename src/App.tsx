import { Navigate, Route, Routes } from "react-router-dom";
import { AdminShell } from "./components/AdminShell";
import { StoreShell } from "./components/StoreShell";
import { useShop } from "./lib/shop";
import { CartPage } from "./pages/CartPage";
import { CatalogPage } from "./pages/CatalogPage";
import { CheckoutPage } from "./pages/CheckoutPage";
import { HomePage } from "./pages/HomePage";
import { ProductPage } from "./pages/ProductPage";
import { ThanksPage } from "./pages/ThanksPage";
import { TrackPage } from "./pages/TrackPage";
import { DashboardPage } from "./pages/admin/DashboardPage";
import { LoginPage } from "./pages/admin/LoginPage";
import { OrderPage } from "./pages/admin/OrderPage";
import { OrdersPage } from "./pages/admin/OrdersPage";
import { ProductFormPage } from "./pages/admin/ProductFormPage";
import { ProductsPage } from "./pages/admin/ProductsPage";
import { SettingsPage } from "./pages/admin/SettingsPage";
import { SuppliersPage } from "./pages/admin/SuppliersPage";

function AdminGuard() {
  const { ready, isAdmin } = useShop();
  if (!ready) return <p className="boot">Abriendo el panel…</p>;
  if (!isAdmin) return <Navigate to="/admin/entrar" replace />;
  return <AdminShell />;
}

function NotFound() {
  return (
    <section className="wrap page">
      <h1>No está esa página.</h1>
      <p>
        <a href="/">Volver a la tienda</a>
      </p>
    </section>
  );
}

export function App() {
  return (
    <Routes>
      <Route element={<StoreShell />}>
        <Route index element={<HomePage />} />
        <Route path="catalogo" element={<CatalogPage />} />
        <Route path="producto/:slug" element={<ProductPage />} />
        <Route path="cesta" element={<CartPage />} />
        <Route path="pago" element={<CheckoutPage />} />
        <Route path="gracias/:number" element={<ThanksPage />} />
        <Route path="seguimiento" element={<TrackPage />} />
      </Route>
      <Route path="admin/entrar" element={<LoginPage />} />
      <Route path="admin" element={<AdminGuard />}>
        <Route index element={<DashboardPage />} />
        <Route path="pedidos" element={<OrdersPage />} />
        <Route path="pedidos/:id" element={<OrderPage />} />
        <Route path="productos" element={<ProductsPage />} />
        <Route path="productos/:id" element={<ProductFormPage />} />
        <Route path="proveedores" element={<SuppliersPage />} />
        <Route path="ajustes" element={<SettingsPage />} />
      </Route>
      <Route path="*" element={<NotFound />} />
    </Routes>
  );
}
