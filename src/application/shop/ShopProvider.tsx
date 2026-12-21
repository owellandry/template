import { useEffect, useMemo, useState, type ReactNode } from "react";
import { createLocalCartStorage } from "@/infrastructure/cart/local-cart-storage";
import { createStripeGateway } from "@/infrastructure/payments/stripe-gateway";
import type { StoreSettings } from "@/application/ports/settings-repository";
import { addLine, setLineQty } from "@/domain/cart/cart";
import type { Coupon, PublicCoupon } from "@/domain/coupon/coupon";
import { findVariant, isSoldOut, maxQty } from "@/domain/product/stock";
import { defaultShippingConfig } from "@/domain/shipping/shipping";
import { createShopBackend } from "@/infrastructure/shop-backend";
import type { ShopBackend } from "@/application/ports/shop-backend";
import type { CartLine } from "@/domain/cart/cart";
import type { NewOrderNotice, Order } from "@/domain/order/order";
import { requireReason, requiresReason } from "@/domain/order/order-rules";
import type { Product } from "@/domain/product/product";
import type { Supplier } from "@/domain/supplier/supplier";
import { applySetup } from "@/application/setup/apply-setup";
import { applyTheme, cacheTheme } from "@/application/theme/apply-theme";
import { archiveInput, applyBulkPatch, bulkPatchProblem, duplicateInput } from "@/domain/product/bulk";
import { defaultTheme } from "@/domain/theme/theme";
import { backendChanged } from "@/domain/setup/setup-config";
import type { AdminRole } from "@/domain/team/roles";
import { readSetup, updateSetup } from "@/infrastructure/setup/setup-store";
import { ShopContext, type ShopValue } from "./shop-context";

export function ShopProvider({ children }: { children: ReactNode }) {
  const cartStorage = useMemo(() => createLocalCartStorage(), []);
  const [backend, setBackend] = useState<ShopBackend | null>(null);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [coupons, setCoupons] = useState<Coupon[]>([]);
  const [settings, setSettings] = useState<StoreSettings>(() => ({
    shipping: defaultShippingConfig(),
    cardEnabled: false,
  }));
  const [coupon, setCoupon] = useState<PublicCoupon | null>(null);
  const payment = useMemo(() => createStripeGateway(), []);
  const [cart, setCart] = useState<CartLine[]>(() => cartStorage.load());
  const [isAdmin, setIsAdmin] = useState(false);
  const [email, setEmail] = useState<string | null>(null);
  const [newOrders, setNewOrders] = useState<NewOrderNotice[]>([]);

  // Pedidos nuevos en tiempo real, solo con sesión de admin (Supabase Realtime o evento `storage` en la demo).
  useEffect(() => {
    if (!backend || !isAdmin) return;
    return backend.orders.subscribeNew((notice) => {
      setNewOrders((current) => (current.some((entry) => entry.id === notice.id) ? current : [...current, notice]));
      void backend.orders.list().then(setOrders, () => undefined);
    });
  }, [backend, isAdmin]);
  const [role, setRole] = useState<AdminRole | null>(null);
  const [, setSetupRevision] = useState(0);

  useEffect(() => {
    let live = true;
    void createShopBackend()
      .then((next) => {
        if (live) setBackend(next);
      })
      .catch((caught: unknown) => {
        if (!live) return;
        setError(caught instanceof Error ? caught.message : "No pude iniciar la tienda.");
        setReady(true);
      });
    return () => {
      live = false;
    };
  }, []);

  useEffect(() => {
    if (!backend) return;
    let live = true;
    void (async () => {
      try {
        const [session, nextProducts, nextSettings] = await Promise.all([
          backend.auth.currentSession(),
          backend.products.list(),
          // Un esquema antiguo sin las columnas nuevas no tiene que romper la tienda.
          backend.settings.load().catch(() => null),
        ]);
        if (!live) return;
        setProducts(nextProducts);
        if (nextSettings) setSettings(nextSettings);
        if (session) {
          const [nextSuppliers, nextOrders, nextCoupons] = await Promise.all([
            backend.suppliers.list(),
            backend.orders.list(),
            backend.coupons.list().catch(() => []),
          ]);
          if (!live) return;
          setEmail(session.email);
          setRole(session.role ?? "admin");
          setIsAdmin(true);
          setSuppliers(nextSuppliers);
          setOrders(nextOrders);
          setCoupons(nextCoupons);
        }
      } catch (caught) {
        if (!live) return;
        setError(caught instanceof Error ? caught.message : "No pude abrir la tienda.");
      } finally {
        if (live) setReady(true);
      }
    })();
    return () => {
      live = false;
    };
  }, [backend]);

  // El tema de la tienda: se aplica en cuanto llegan los ajustes y se guarda para el próximo arranque.
  useEffect(() => {
    const theme = settings.theme ?? defaultTheme();
    applyTheme(theme);
    cacheTheme(theme);
  }, [settings.theme]);

  function rememberCart(lines: CartLine[]) {
    setCart(lines);
    cartStorage.save(lines);
  }

  async function reloadAdmin() {
    if (!backend) return;
    const [nextProducts, nextSuppliers, nextOrders, nextCoupons] = await Promise.all([
      backend.products.list(),
      backend.suppliers.list(),
      backend.orders.list(),
      backend.coupons.list().catch(() => []),
    ]);
    setProducts(nextProducts);
    setSuppliers(nextSuppliers);
    setOrders(nextOrders);
    setCoupons(nextCoupons);
  }

  if (!backend) return <p className="boot">Cargando la tienda…</p>;

  const value: ShopValue = {
    ready,
    mode: backend.mode,
    error,
    products,
    suppliers,
    orders,
    coupons,
    settings,
    coupon,
    payment,
    customer: backend.customer,
    cart,
    isAdmin,
    email,
    role,
    addToCart(productId, qty = 1, variantId = null) {
      const product = products.find((entry) => entry.id === productId);
      if (!product || !product.active || isSoldOut(product)) return;
      const variant = findVariant(product, variantId);
      // Una pieza con variantes no se añade sin elegir una.
      if (product.variants.length > 0 && !variant) return;
      const limit = maxQty(product, variant);
      if (limit < 1) return;
      rememberCart(addLine(cart, { productId, variantId: variant?.id ?? null, qty }, limit));
    },
    setQty(productId, qty, variantId = null) {
      const product = products.find((entry) => entry.id === productId);
      const limit = product ? Math.max(1, maxQty(product, findVariant(product, variantId))) : 20;
      rememberCart(setLineQty(cart, { productId, variantId }, qty, limit));
    },
    clearCart() {
      rememberCart([]);
      setCoupon(null);
    },
    async applyCoupon(code, subtotalCents) {
      const checked = await backend.coupons.check(code, subtotalCents);
      setCoupon(checked);
      return checked;
    },
    removeCoupon() {
      setCoupon(null);
    },
    async placeOrder(input) {
      const order = await backend.orders.place({ ...input, couponCode: coupon?.code ?? "", items: cart });
      rememberCart([]);
      setCoupon(null);
      // El stock ha cambiado: se vuelve a leer el catálogo para que la tienda no enseñe unidades que ya no hay.
      setProducts(await backend.products.list());
      if (isAdmin) setOrders(await backend.orders.list());
      return order;
    },
    lookupOrder: (number, mail) => backend.orders.lookup(number, mail),
    requestReturn: (number, mail, input) => backend.orders.requestReturn(number, mail, input),
    async resolveReturn(orderId, decision, note) {
      await backend.orders.resolveReturn(orderId, decision, note);
      setOrders(await backend.orders.list());
    },
    uploadImage: (file) => backend.images.upload(file),
    async saveSettings(next) {
      // Quien guarda solo envío o tarjeta no pisa el tema.
      const merged = { ...next, theme: next.theme ?? settings.theme };
      await backend.settings.save(merged);
      setSettings(merged);
    },
    async saveCoupon(input) {
      await backend.coupons.save(input);
      setCoupons(await backend.coupons.list());
    },
    async deleteCoupon(id) {
      await backend.coupons.remove(id);
      setCoupons(await backend.coupons.list());
    },
    async signIn(nextEmail, password) {
      const session = await backend.auth.signIn(nextEmail, password);
      setEmail(session.email);
      setRole(session.role ?? "admin");
      setIsAdmin(true);
      await reloadAdmin();
    },
    async signOut() {
      await backend.auth.signOut();
      setEmail(null);
      setRole(null);
      setIsAdmin(false);
      setSuppliers([]);
      setOrders([]);
      setCoupons([]);
      setProducts(await backend.products.list());
    },
    async saveProduct(input) {
      await backend.products.save(input);
      await reloadAdmin();
    },
    async deleteProduct(id) {
      await backend.products.remove(id);
      await reloadAdmin();
    },
    async saveSupplier(input) {
      await backend.suppliers.save(input);
      await reloadAdmin();
    },
    async deleteSupplier(id) {
      await backend.suppliers.remove(id);
      await reloadAdmin();
    },
    async updateOrder(id, patch) {
      // Cancelar o reembolsar exige motivo (la base de datos también lo comprueba).
      const before = orders.find((entry) => entry.id === id);
      const note = before && before.status !== patch.status && requiresReason(patch.status) ? requireReason(patch.note ?? "") : patch.note;
      await backend.orders.update(id, { ...patch, note });
      // Cancelar devuelve stock: se refresca también el catálogo.
      const [nextOrders, nextProducts] = await Promise.all([backend.orders.list(), backend.products.list()]);
      setOrders(nextOrders);
      setProducts(nextProducts);
    },
    orderEvents: (orderId) => backend.orders.events(orderId),
    getInvoice: (orderId) => backend.orders.getInvoice(orderId),
    issueInvoice: (orderId, vatBp) => backend.orders.issueInvoice(orderId, vatBp),
    async sendToSupplier(orderId, supplierId) {
      const result = await backend.orders.sendToSupplier(orderId, supplierId);
      setOrders(await backend.orders.list());
      return result;
    },
    resendCustomerEmail: (orderId, event) => backend.orders.resendCustomerEmail(orderId, event),
    newOrders,
    clearNewOrders: () => setNewOrders([]),
    async resetDemo() {
      await backend.resetDemo();
      setProducts(await backend.products.list());
      setCoupon(null);
      setSettings(await backend.settings.load());
      if (isAdmin) {
        setSuppliers(await backend.suppliers.list());
        setOrders(await backend.orders.list());
      }
    },
    async saveSetup(config, options = {}) {
      const installed = readSetup();
      const jwt = (await backend.auth.accessToken?.()) ?? null;
      // Si cambia el backend no se copia nada al actual: la página pide recargar.
      if (installed && !backendChanged(installed, config)) {
        await backend.settings.syncSale({ shop: config.shop, payments: config.payments });
      }
      const saved = await updateSetup(config, { jwt, ...options });
      applySetup(saved);
      setSetupRevision((value) => value + 1);
      return saved;
    },
    async duplicateProduct(id) {
      const source = products.find((entry) => entry.id === id);
      if (!source) throw new Error("Esa pieza ya no está.");
      await backend.products.save(duplicateInput(source, products));
      await reloadAdmin();
    },
    async setProductArchived(id, archived) {
      const source = products.find((entry) => entry.id === id);
      if (!source) throw new Error("Esa pieza ya no está.");
      await backend.products.save(archiveInput(source, archived));
      await reloadAdmin();
    },
    async bulkUpdateProducts(ids, patch) {
      const problem = bulkPatchProblem(patch);
      if (problem) throw new Error(problem);
      const failed: string[] = [];
      let done = 0;
      for (const id of ids) {
        const source = products.find((entry) => entry.id === id);
        if (!source) continue;
        try {
          await backend.products.save(applyBulkPatch(source, patch));
          done += 1;
        } catch (caught) {
          failed.push(`${source.name}: ${caught instanceof Error ? caught.message : "no se pudo guardar"}`);
        }
      }
      await reloadAdmin();
      return { done, failed };
    },
    loadAudit: () => backend.audit.list(),
    loadTeam: () => backend.team.list(),
    changeRole: (userId, nextRole) => backend.team.setRole(userId, nextRole),
    promoteByEmail: (mail, nextRole) => backend.team.setRoleByEmail(mail, nextRole),
    exportBackup: () => backend.backup.export(),
    reloadAdmin,
    async importBackup(backup) {
      const report = await backend.backup.import(backup);
      await reloadAdmin();
      setSettings(await backend.settings.load());
      return report;
    },
  };

  return <ShopContext.Provider value={value}>{children}</ShopContext.Provider>;
}
