import { createContext, useContext } from "react";
import type { CustomerAccount } from "@/application/ports/customer-account";
import type { PaymentGateway } from "@/application/ports/payment-gateway";
import type { ReturnDecision } from "@/application/ports/order-repository";
import type { ShopMode } from "@/application/ports/shop-backend";
import type { StoreSettings } from "@/application/ports/settings-repository";
import type { Coupon, CouponInput, PublicCoupon } from "@/domain/coupon/coupon";
import type { CartLine } from "@/domain/cart/cart";
import type { CheckoutInput } from "@/domain/checkout/checkout";
import type { Order, OrderStatus, PublicOrder, ReturnReason } from "@/domain/order/order";
import type { Product, ProductInput } from "@/domain/product/product";
import type { Supplier, SupplierInput } from "@/domain/supplier/supplier";

export type ShopValue = {
  ready: boolean;
  mode: ShopMode;
  error: string | null;
  products: Product[];
  suppliers: Supplier[];
  orders: Order[];
  coupons: Coupon[];
  /** Tarifas de envío y pago con tarjeta (públicas). */
  settings: StoreSettings;
  /** Cupón aplicado a la cesta, ya comprobado. */
  coupon: PublicCoupon | null;
  payment: PaymentGateway;
  /** Cuentas de cliente (opcionales); el estado de sesión lo lleva `CustomerProvider`. */
  customer: CustomerAccount;
  cart: CartLine[];
  isAdmin: boolean;
  email: string | null;
  addToCart: (productId: string, qty?: number, variantId?: string | null) => void;
  setQty: (productId: string, qty: number, variantId?: string | null) => void;
  clearCart: () => void;
  applyCoupon: (code: string, subtotalCents: number) => Promise<PublicCoupon>;
  removeCoupon: () => void;
  placeOrder: (input: Omit<CheckoutInput, "items">) => Promise<Order>;
  lookupOrder: (number: string, email: string) => Promise<PublicOrder | null>;
  requestReturn: (
    number: string,
    email: string,
    input: { reason: ReturnReason; comment: string },
  ) => Promise<void>;
  resolveReturn: (orderId: string, decision: ReturnDecision, note: string) => Promise<void>;
  uploadImage: (file: Blob & { name?: string }) => Promise<string>;
  saveSettings: (next: StoreSettings) => Promise<void>;
  saveCoupon: (input: CouponInput) => Promise<void>;
  deleteCoupon: (id: string) => Promise<void>;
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
