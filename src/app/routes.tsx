import { lazy, type ComponentType } from "react";
import type { RouteObject } from "react-router-dom";
import { AdminGuard } from "@/ui/guards/AdminGuard";
import { StoreShell } from "@/ui/layouts/StoreShell";
import { NotFoundPage } from "@/ui/pages/NotFoundPage";

/**
 * Chunk routes: cada página se carga con un import() dinámico, así que va en su
 * propio chunk. El bundle inicial solo lleva el router y los shells; las rutas
 * que el usuario no ha pedido (sobre todo el panel privado) no se descargan
 * hasta que las visita.
 */
function chunk<K extends string, M extends Record<K, ComponentType>>(
  load: () => Promise<M>,
  name: K,
) {
  return lazy(async () => {
    const module = await load();
    return { default: module[name] };
  });
}

// Tienda
const SetupPage = chunk(() => import("@/ui/pages/setup/SetupPage"), "SetupPage");
const HomePage = chunk(() => import("@/ui/pages/store/HomePage"), "HomePage");
const CatalogPage = chunk(() => import("@/ui/pages/store/CatalogPage"), "CatalogPage");
const ProductPage = chunk(() => import("@/ui/pages/store/ProductPage"), "ProductPage");
const CartPage = chunk(() => import("@/ui/pages/store/CartPage"), "CartPage");
const CheckoutPage = chunk(() => import("@/ui/pages/store/CheckoutPage"), "CheckoutPage");
const ThanksPage = chunk(() => import("@/ui/pages/store/ThanksPage"), "ThanksPage");
const LegalPage = chunk(() => import("@/ui/pages/store/LegalPage"), "LegalPage");
const TrackPage = chunk(() => import("@/ui/pages/store/TrackPage"), "TrackPage");
const FavoritesPage = chunk(() => import("@/ui/pages/store/FavoritesPage"), "FavoritesPage");
const AccountPage = chunk(() => import("@/ui/pages/store/AccountPage"), "AccountPage");
const CustomerLoginPage = chunk(() => import("@/ui/pages/store/AccountAuthPages"), "CustomerLoginPage");
const CustomerRegisterPage = chunk(() => import("@/ui/pages/store/AccountAuthPages"), "CustomerRegisterPage");
const CustomerForgotPage = chunk(() => import("@/ui/pages/store/AccountAuthPages"), "CustomerForgotPage");
const CustomerResetPage = chunk(() => import("@/ui/pages/store/AccountAuthPages"), "CustomerResetPage");
const NewsletterResultPage = chunk(() => import("@/ui/pages/store/NewsletterResultPage"), "NewsletterResultPage");

// Panel
const LoginPage = chunk(() => import("@/ui/pages/admin/LoginPage"), "LoginPage");
const DashboardPage = chunk(() => import("@/ui/pages/admin/DashboardPage"), "DashboardPage");
const OrdersPage = chunk(() => import("@/ui/pages/admin/OrdersPage"), "OrdersPage");
const OrderPage = chunk(() => import("@/ui/pages/admin/OrderPage"), "OrderPage");
const ProductsPage = chunk(() => import("@/ui/pages/admin/ProductsPage"), "ProductsPage");
const ProductFormPage = chunk(() => import("@/ui/pages/admin/ProductFormPage"), "ProductFormPage");
const SuppliersPage = chunk(() => import("@/ui/pages/admin/SuppliersPage"), "SuppliersPage");
const SettingsPage = chunk(() => import("@/ui/pages/admin/SettingsPage"), "SettingsPage");
const DeliveryNotePage = chunk(() => import("@/ui/pages/admin/OrderDocumentPages"), "DeliveryNotePage");
const InvoicePage = chunk(() => import("@/ui/pages/admin/OrderDocumentPages"), "InvoicePage");
const CustomersPage = chunk(() => import("@/ui/pages/admin/CustomersPage"), "CustomersPage");
const CustomerPage = chunk(() => import("@/ui/pages/admin/CustomersPage"), "CustomerPage");
const CouponsPage = chunk(() => import("@/ui/pages/admin/CouponsPage"), "CouponsPage");
const ReportsPage = chunk(() => import("@/ui/pages/admin/ReportsPage"), "ReportsPage");
const TeamPage = chunk(() => import("@/ui/pages/admin/TeamPage"), "TeamPage");
const AuditPage = chunk(() => import("@/ui/pages/admin/AuditPage"), "AuditPage");

// Portal de proveedor
const SupplierLoginPage = chunk(() => import("@/ui/pages/supplier/SupplierPortal"), "SupplierLoginPage");
const SupplierGuard = chunk(() => import("@/ui/pages/supplier/SupplierPortal"), "SupplierGuard");
const SupplierStockPage = chunk(() => import("@/ui/pages/supplier/SupplierPortal"), "SupplierStockPage");
const SupplierOrdersPage = chunk(() => import("@/ui/pages/supplier/SupplierPortal"), "SupplierOrdersPage");

/** Rutas públicas: la tienda, envuelta en su layout. */
export const publicRoutes: RouteObject[] = [
  {
    element: <StoreShell />,
    children: [
      { index: true, element: <HomePage /> },
      { path: "catalogo", element: <CatalogPage /> },
      { path: "producto/:slug", element: <ProductPage /> },
      { path: "cesta", element: <CartPage /> },
      { path: "pago", element: <CheckoutPage /> },
      { path: "gracias/:number", element: <ThanksPage /> },
      { path: "seguimiento", element: <TrackPage /> },
      { path: "legal/:slug", element: <LegalPage /> },
      { path: "favoritos", element: <FavoritesPage /> },
      { path: "boletin/:estado", element: <NewsletterResultPage /> },
      { path: "cuenta", element: <AccountPage /> },
      { path: "cuenta/entrar", element: <CustomerLoginPage /> },
      { path: "cuenta/registro", element: <CustomerRegisterPage /> },
      { path: "cuenta/recuperar", element: <CustomerForgotPage /> },
      { path: "cuenta/restablecer", element: <CustomerResetPage /> },
    ],
  },
];

/** Entrada al panel: pública, pero solo enseña el formulario de acceso. */
export const authRoutes: RouteObject[] = [{ path: "admin/entrar", element: <LoginPage /> }];

/** Rutas privadas: el guard exige sesión de admin antes de cargar el panel. */
export const privateRoutes: RouteObject[] = [
  {
    path: "admin",
    element: <AdminGuard />,
    children: [
      { index: true, element: <DashboardPage /> },
      { path: "pedidos", element: <OrdersPage /> },
      { path: "pedidos/:id", element: <OrderPage /> },
      { path: "pedidos/:id/albaran", element: <DeliveryNotePage /> },
      { path: "pedidos/:id/factura", element: <InvoicePage /> },
      { path: "clientes", element: <CustomersPage /> },
      { path: "clientes/:email", element: <CustomerPage /> },
      { path: "productos", element: <ProductsPage /> },
      { path: "productos/:id", element: <ProductFormPage /> },
      { path: "proveedores", element: <SuppliersPage /> },
      { path: "cupones", element: <CouponsPage /> },
      { path: "informes", element: <ReportsPage /> },
      { path: "equipo", element: <TeamPage /> },
      { path: "auditoria", element: <AuditPage /> },
      { path: "ajustes", element: <SettingsPage /> },
    ],
  },
];

/** Portal de proveedor: acceso propio y rutas protegidas por su guard (cuentas con rol `supplier`). */
export const supplierRoutes: RouteObject[] = [
  { path: "proveedor/entrar", element: <SupplierLoginPage /> },
  {
    path: "proveedor",
    element: <SupplierGuard />,
    children: [
      { index: true, element: <SupplierStockPage /> },
      { path: "pedidos", element: <SupplierOrdersPage /> },
    ],
  },
];

export const appRoutes: RouteObject[] = [
  { path: "setup", element: <SetupPage /> },
  ...publicRoutes,
  ...authRoutes,
  ...privateRoutes,
  ...supplierRoutes,
  { path: "*", element: <NotFoundPage /> },
];
