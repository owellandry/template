import { createContext, useContext } from "react";
import type { CustomerAccount } from "@/application/ports/customer-account";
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
import type { ImportReport } from "@/application/ports/backup-repository";
import type { UpdateAuth } from "@/application/ports/setup-repository";
import type { AuditEntry } from "@/domain/audit/audit";
import type { BackupFile } from "@/domain/backup/backup";
import type { BulkPatch } from "@/domain/product/bulk";
import type { SetupConfig } from "@/domain/setup/setup-config";
import type { AdminRole, TeamMember, UserRole } from "@/domain/team/roles";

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
  /** Rol de la sesión del panel (null si no hay sesión). */
  role: AdminRole | null;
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
  /** Edita marca, envío, moneda y pagos de la instalación (y los copia a `shop_settings`). */
  saveSetup: (config: SetupConfig, options?: Pick<UpdateAuth, "token" | "confirmBackendChange">) => Promise<SetupConfig>;
  duplicateProduct: (id: string) => Promise<void>;
  setProductArchived: (id: string, archived: boolean) => Promise<void>;
  /** Aplica el mismo cambio a varias piezas. Devuelve cuántas se guardaron y los fallos. */
  bulkUpdateProducts: (ids: string[], patch: BulkPatch) => Promise<{ done: number; failed: string[] }>;
  loadAudit: () => Promise<AuditEntry[]>;
  loadTeam: () => Promise<TeamMember[]>;
  changeRole: (userId: string, role: UserRole) => Promise<void>;
  promoteByEmail: (email: string, role: AdminRole) => Promise<TeamMember>;
  exportBackup: () => Promise<BackupFile>;
  importBackup: (backup: BackupFile) => Promise<ImportReport>;
  /** Vuelve a leer piezas, proveedores, pedidos y cupones (tras cambios hechos fuera del contexto, p. ej. sincronización de stock). */
  reloadAdmin: () => Promise<void>;
};

export const ShopContext = createContext<ShopValue | null>(null);

export function useShop(): ShopValue {
  const value = useContext(ShopContext);
  if (!value) throw new Error("useShop tiene que usarse dentro de ShopProvider.");
  return value;
}
