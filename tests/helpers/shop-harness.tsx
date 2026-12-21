import { useMemo, useState, type ReactNode } from "react";
import { MemoryRouter } from "react-router-dom";
import { CustomerProvider } from "@/application/customer/CustomerProvider";
import type { StoreSettings } from "@/application/ports/settings-repository";
import { ShopContext, type ShopValue } from "@/application/shop/shop-context";
import { addLine, setLineQty, type CartLine } from "@/domain/cart/cart";
import type { PublicCoupon } from "@/domain/coupon/coupon";
import { findVariant, maxQty } from "@/domain/product/stock";
import { createDemoCustomerAccount } from "@/infrastructure/demo/demo-customer-account";
import { createFakeGateway } from "@/infrastructure/payments/stripe-gateway";
import { demoEnv } from "./demo-env";

const unused = () => Promise.reject(new Error("No se usa en este test."));

export type HarnessOptions = {
  initialCart?: CartLine[];
  settings?: Partial<StoreSettings>;
  cardAvailable?: boolean;
  route?: string;
};

/** ShopContext de verdad sobre el almacén demo (sin Supabase ni `import.meta.env`) y un router en memoria. */
export function ShopHarness({ children, ...options }: HarnessOptions & { children: ReactNode }) {
  const env = useMemo(() => demoEnv(), []);
  const payment = useMemo(() => createFakeGateway({ available: options.cardAvailable === true }), [options.cardAvailable]);
  const customer = useMemo(
    () => createDemoCustomerAccount(localStorage, env.store, () => crypto.randomUUID()),
    [env],
  );
  const [cart, setCart] = useState<CartLine[]>(options.initialCart ?? []);
  const [coupon, setCoupon] = useState<PublicCoupon | null>(null);
  const products = env.store.read().products;
  const settings: StoreSettings = { ...env.store.read().settings, ...options.settings };

  const value: ShopValue = {
    ready: true,
    mode: "demo",
    error: null,
    products,
    suppliers: [],
    orders: [],
    coupons: [],
    settings,
    coupon,
    payment,
    customer,
    cart,
    isAdmin: false,
    email: null,
    role: null,
    newOrders: [],
    clearNewOrders: () => undefined,
    addToCart(productId, qty = 1, variantId = null) {
      const product = products.find((entry) => entry.id === productId);
      if (!product) return;
      const variant = findVariant(product, variantId);
      setCart((current) => addLine(current, { productId, variantId: variant?.id ?? null, qty }, maxQty(product, variant)));
    },
    setQty(productId, qty, variantId = null) {
      const product = products.find((entry) => entry.id === productId);
      const limit = product ? Math.max(1, maxQty(product, findVariant(product, variantId))) : 20;
      setCart((current) => setLineQty(current, { productId, variantId }, qty, limit));
    },
    clearCart() {
      setCart([]);
      setCoupon(null);
    },
    async applyCoupon(code, subtotalCents) {
      const checked = await env.coupons.check(code, subtotalCents);
      setCoupon(checked);
      return checked;
    },
    removeCoupon: () => setCoupon(null),
    async placeOrder(input) {
      const order = await env.orders.place({ ...input, couponCode: coupon?.code ?? "", items: cart });
      setCart([]);
      setCoupon(null);
      return order;
    },
    lookupOrder: env.orders.lookup,
    requestReturn: env.orders.requestReturn,
    resolveReturn: unused,
    uploadImage: unused,
    saveSettings: unused,
    saveCoupon: unused,
    deleteCoupon: unused,
    signIn: unused,
    signOut: unused,
    saveProduct: unused,
    deleteProduct: unused,
    saveSupplier: unused,
    deleteSupplier: unused,
    updateOrder: unused,
    resetDemo: unused,
    orderEvents: unused,
    getInvoice: unused,
    issueInvoice: unused,
    sendToSupplier: unused,
    resendCustomerEmail: unused,
    saveSetup: unused,
    duplicateProduct: unused,
    setProductArchived: unused,
    bulkUpdateProducts: unused,
    loadAudit: unused,
    loadTeam: unused,
    changeRole: unused,
    promoteByEmail: unused,
    exportBackup: unused,
    importBackup: unused,
    reloadAdmin: async () => undefined,
  };

  return (
    <MemoryRouter initialEntries={[options.route ?? "/"]}>
      <ShopContext.Provider value={value}>
        <CustomerProvider>{children}</CustomerProvider>
      </ShopContext.Provider>
    </MemoryRouter>
  );
}
