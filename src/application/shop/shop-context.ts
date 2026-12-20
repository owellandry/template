import { createContext, useContext } from "react";
import type { ShopMode } from "@/application/ports/shop-backend";
import type { CartLine } from "@/domain/cart/cart";
import type { CheckoutInput } from "@/domain/checkout/checkout";
import type { Order, OrderStatus, PublicOrder } from "@/domain/order/order";
import type { Product, ProductInput } from "@/domain/product/product";
import type { Supplier, SupplierInput } from "@/domain/supplier/supplier";

export type ShopValue = {
  ready: boolean;
  mode: ShopMode;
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

export const ShopContext = createContext<ShopValue | null>(null);

export function useShop(): ShopValue {
  const value = useContext(ShopContext);
  if (!value) throw new Error("useShop tiene que usarse dentro de ShopProvider.");
  return value;
}
