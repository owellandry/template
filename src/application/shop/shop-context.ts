import { createContext, useContext } from "react";
import type { PaymentGateway } from "@/application/ports/payment-gateway";
import type { ReturnDecision } from "@/application/ports/order-repository";
import type { ShopMode } from "@/application/ports/shop-backend";
import type { StoreSettings } from "@/application/ports/settings-repository";
import type { Coupon, CouponInput, PublicCoupon } from "@/domain/coupon/coupon";
import type { CartLine } from "@/domain/cart/cart";
import type { CheckoutInput } from "@/domain/checkout/checkout";
import type { Invoice } from "@/domain/order/invoice";
import type { NewOrderNotice, Order, OrderEvent, OrderPatch, PublicOrder, ReturnReason } from "@/domain/order/order";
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
  updateOrder: (id: string, patch: OrderPatch) => Promise<void>;
  /** Historial de estados de un pedido, o de todos si no se da id. */
  orderEvents: (orderId?: string) => Promise<OrderEvent[]>;
  getInvoice: (orderId: string) => Promise<Invoice | null>;
  issueInvoice: (orderId: string, vatBp: number) => Promise<Invoice>;
  sendToSupplier: (orderId: string, supplierId: string) => Promise<{ sentAt: string; simulated: boolean }>;
  resendCustomerEmail: (orderId: string, event: string) => Promise<{ simulated: boolean }>;
  /** Pedidos nuevos que han entrado mientras el panel estaba abierto (Realtime). */
  newOrders: NewOrderNotice[];
  clearNewOrders: () => void;
  resetDemo: () => Promise<void>;
};

export const ShopContext = createContext<ShopValue | null>(null);

export function useShop(): ShopValue {
  const value = useContext(ShopContext);
  if (!value) throw new Error("useShop tiene que usarse dentro de ShopProvider.");
  return value;
}
