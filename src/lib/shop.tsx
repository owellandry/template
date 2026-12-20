import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { createDemoBackend, type Backend } from "./demo";
import { createSupabaseBackend, shopMode } from "./supabaseApi";
import type {
  CartLine,
  CheckoutInput,
  Order,
  OrderStatus,
  Product,
  ProductInput,
  PublicOrder,
  Supplier,
  SupplierInput,
} from "./types";

const CART_KEY = "casa-lote-cart";
export const LAST_ORDER_KEY = "casa-lote-last-order";

type ShopValue = {
  ready: boolean;
  mode: "demo" | "supabase";
  error: string | null;
  products: Product[];
  suppliers: Supplier[];
  orders: Order[];
  cart: CartLine[];
  isAdmin: boolean;
  email: string | null;
  addToCart: (productId: string, qty?: number) => void;
  setQty: (productId: string, qty: number) => void;
  clearCart: () => void;
  placeOrder: (input: Omit<CheckoutInput, "items">) => Promise<Order>;
  lookupOrder: (number: string, email: string) => Promise<PublicOrder | null>;
  signIn: (email: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
  saveProduct: (input: ProductInput) => Promise<void>;
  deleteProduct: (id: string) => Promise<void>;
  saveSupplier: (input: SupplierInput) => Promise<void>;
  deleteSupplier: (id: string) => Promise<void>;
  updateOrder: (id: string, patch: { status: OrderStatus; supplierRef: string }) => Promise<void>;
  resetDemo: () => Promise<void>;
};

const ShopContext = createContext<ShopValue | null>(null);

function loadCart(): CartLine[] {
  try {
    const raw = localStorage.getItem(CART_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as CartLine[];
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (line) =>
        !!line &&
        typeof line.productId === "string" &&
        Number.isInteger(line.qty) &&
        line.qty >= 1 &&
        line.qty <= 20,
    );
  } catch {
    return [];
  }
}

function writeCart(lines: CartLine[]) {
  try {
    localStorage.setItem(CART_KEY, JSON.stringify(lines));
  } catch {
    // En modo privado la cesta se queda solo en memoria.
  }
}

export function ShopProvider({ children }: { children: ReactNode }) {
  const backend = useMemo<Backend>(
    () => (shopMode() === "supabase" ? createSupabaseBackend() : createDemoBackend()),
    [],
  );
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [cart, setCart] = useState<CartLine[]>(loadCart);
  const [isAdmin, setIsAdmin] = useState(false);
  const [email, setEmail] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    void (async () => {
      try {
        const [session, nextProducts] = await Promise.all([
          backend.currentSession(),
          backend.listProducts(),
        ]);
        if (!live) return;
        setProducts(nextProducts);
        if (session) {
          const [nextSuppliers, nextOrders] = await Promise.all([
            backend.listSuppliers(),
            backend.listOrders(),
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
    writeCart(lines);
  }

  async function reloadAdmin() {
    const [nextProducts, nextSuppliers, nextOrders] = await Promise.all([
      backend.listProducts(),
      backend.listSuppliers(),
      backend.listOrders(),
    ]);
    setProducts(nextProducts);
    setSuppliers(nextSuppliers);
    setOrders(nextOrders);
  }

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
      const order = await backend.placeOrder({ ...input, items: cart });
      rememberCart([]);
      if (isAdmin) setOrders(await backend.listOrders());
      return order;
    },
    lookupOrder: (number, mail) => backend.lookupOrder(number, mail),
    async signIn(nextEmail, password) {
      const session = await backend.signIn(nextEmail, password);
      setEmail(session.email);
      setIsAdmin(true);
      await reloadAdmin();
    },
    async signOut() {
      await backend.signOut();
      setEmail(null);
      setIsAdmin(false);
      setSuppliers([]);
      setOrders([]);
      setProducts(await backend.listProducts());
    },
    async saveProduct(input) {
      await backend.saveProduct(input);
      await reloadAdmin();
    },
    async deleteProduct(id) {
      await backend.deleteProduct(id);
      await reloadAdmin();
    },
    async saveSupplier(input) {
      await backend.saveSupplier(input);
      await reloadAdmin();
    },
    async deleteSupplier(id) {
      await backend.deleteSupplier(id);
      await reloadAdmin();
    },
    async updateOrder(id, patch) {
      await backend.updateOrder(id, patch);
      setOrders(await backend.listOrders());
    },
    async resetDemo() {
      await backend.resetDemo();
      setProducts(await backend.listProducts());
      if (isAdmin) {
        setSuppliers(await backend.listSuppliers());
        setOrders(await backend.listOrders());
      }
    },
  };

  return <ShopContext.Provider value={value}>{children}</ShopContext.Provider>;
}

export function useShop(): ShopValue {
  const value = useContext(ShopContext);
  if (!value) throw new Error("useShop tiene que usarse dentro de ShopProvider.");
  return value;
}
