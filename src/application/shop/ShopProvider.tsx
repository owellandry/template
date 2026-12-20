import { useEffect, useMemo, useState, type ReactNode } from "react";
import { createLocalCartStorage } from "@/infrastructure/cart/local-cart-storage";
import { createShopBackend } from "@/infrastructure/shop-backend";
import type { ShopBackend } from "@/application/ports/shop-backend";
import type { CartLine } from "@/domain/cart/cart";
import type { Order } from "@/domain/order/order";
import type { Product } from "@/domain/product/product";
import type { Supplier } from "@/domain/supplier/supplier";
import { ShopContext, type ShopValue } from "./shop-context";

export function ShopProvider({ children }: { children: ReactNode }) {
  const cartStorage = useMemo(() => createLocalCartStorage(), []);
  const [backend, setBackend] = useState<ShopBackend | null>(null);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [cart, setCart] = useState<CartLine[]>(() => cartStorage.load());
  const [isAdmin, setIsAdmin] = useState(false);
  const [email, setEmail] = useState<string | null>(null);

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
        const [session, nextProducts] = await Promise.all([
          backend.auth.currentSession(),
          backend.products.list(),
        ]);
        if (!live) return;
        setProducts(nextProducts);
        if (session) {
          const [nextSuppliers, nextOrders] = await Promise.all([
            backend.suppliers.list(),
            backend.orders.list(),
          ]);
          if (!live) return;
          setEmail(session.email);
          setIsAdmin(true);
          setSuppliers(nextSuppliers);
          setOrders(nextOrders);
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

  function rememberCart(lines: CartLine[]) {
    setCart(lines);
    cartStorage.save(lines);
  }

  async function reloadAdmin() {
    if (!backend) return;
    const [nextProducts, nextSuppliers, nextOrders] = await Promise.all([
      backend.products.list(),
      backend.suppliers.list(),
      backend.orders.list(),
    ]);
    setProducts(nextProducts);
    setSuppliers(nextSuppliers);
    setOrders(nextOrders);
  }

  if (!backend) return <p className="boot">Cargando la tienda…</p>;

  const value: ShopValue = {
    ready,
    mode: backend.mode,
    error,
    products,
    suppliers,
    orders,
    cart,
    isAdmin,
    email,
    addToCart(productId, qty = 1) {
      const product = products.find((entry) => entry.id === productId);
      if (!product || !product.active || product.supplierStock === "agotado") return;
      const current = cart.find((line) => line.productId === productId);
      const nextQty = Math.min(20, (current?.qty ?? 0) + qty);
      rememberCart([
        ...cart.filter((line) => line.productId !== productId),
        { productId, qty: nextQty },
      ]);
    },
    setQty(productId, qty) {
      if (qty <= 0) {
        rememberCart(cart.filter((line) => line.productId !== productId));
        return;
      }
      rememberCart(
        cart.map((line) => (line.productId === productId ? { ...line, qty: Math.min(20, qty) } : line)),
      );
    },
    clearCart() {
      rememberCart([]);
    },
    async placeOrder(input) {
      const order = await backend.orders.place({ ...input, items: cart });
      rememberCart([]);
      if (isAdmin) setOrders(await backend.orders.list());
      return order;
    },
    lookupOrder: (number, mail) => backend.orders.lookup(number, mail),
    async signIn(nextEmail, password) {
      const session = await backend.auth.signIn(nextEmail, password);
      setEmail(session.email);
      setIsAdmin(true);
      await reloadAdmin();
    },
    async signOut() {
      await backend.auth.signOut();
      setEmail(null);
      setIsAdmin(false);
      setSuppliers([]);
      setOrders([]);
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
      await backend.orders.update(id, patch);
      setOrders(await backend.orders.list());
    },
    async resetDemo() {
      await backend.resetDemo();
      setProducts(await backend.products.list());
      if (isAdmin) {
        setSuppliers(await backend.suppliers.list());
        setOrders(await backend.orders.list());
      }
    },
  };

  return <ShopContext.Provider value={value}>{children}</ShopContext.Provider>;
}
