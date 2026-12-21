import type { OrderRepository } from "@/application/ports/order-repository";
import { assertBuyer } from "@/domain/checkout/checkout";
import { enabledPaymentMethods } from "@/domain/checkout/payment-methods";
import { normalizeCode } from "@/domain/coupon/coupon";
import { payments, shop } from "@/domain/shared/shop";
import { invoiceSeries, canInvoice, formatInvoiceNumber, invoiceLines, nextInvoiceNumber, type Invoice } from "@/domain/order/invoice";
import {
  DEFAULT_INVOICE_TYPE,
  expeditionDate,
  sealRecord,
  vatTotalOf,
  zonedTimestamp,
} from "@/domain/invoice/verifactu";
import { brand } from "@/domain/shared/brand";
import type { NewOrderNotice, Order, OrderEvent, PublicOrder } from "@/domain/order/order";
import { canRequestReturn, normalizeReturnRequest } from "@/domain/order/returns";
import { quote } from "@/domain/pricing/pricing";
import { adjustStock, variantLabel, type StockMove } from "@/domain/product/stock";
import type { DemoDb } from "./seed";
import { openStorage, type DemoStore } from "./demo-store";
import { ADMIN_SESSION_KEY, DEMO_DB_KEY } from "@/infrastructure/storage-keys";

function toPublic(order: Order): PublicOrder {
  return {
    number: order.number,
    status: order.status,
    createdAt: order.createdAt,
    totalCents: order.totalCents,
    customerName: order.customerName,
    city: order.city,
    items: order.items.map((item) => ({ name: item.name, qty: item.qty })),
    returnRequest: order.returnRequest
      ? {
          reason: order.returnRequest.reason,
          status: order.returnRequest.status,
          note: order.returnRequest.note,
          createdAt: order.returnRequest.createdAt,
        }
      : null,
  };
}

function nextNumber(orders: Order[]): string {
  const seq = orders.reduce((max, order) => {
    const tail = Number(order.number.split("-").at(-1));
    return Number.isFinite(tail) ? Math.max(max, tail) : max;
  }, 1000);
  const now = new Date();
  const yy = String(now.getUTCFullYear()).slice(2);
  const mm = String(now.getUTCMonth() + 1).padStart(2, "0");
  return `CL-${yy}${mm}-${String(seq + 1).padStart(4, "0")}`;
}

function movesOf(order: Order): StockMove[] {
  return order.items.map((item) => ({
    productId: item.productId,
    variantId: item.variantId,
    qty: item.qty,
  }));
}

/** Cancelar devuelve el stock y el uso del cupón; reabrir un pedido cancelado los vuelve a gastar. */
function syncCancellation(db: DemoDb, order: Order, nextStatus: Order["status"]): void {
  const cancelling = nextStatus === "cancelado" && order.status !== "cancelado";
  const reopening = order.status === "cancelado" && nextStatus !== "cancelado";
  if (!cancelling && !reopening) return;
  adjustStock(db.products, movesOf(order), cancelling ? 1 : -1);
  const coupon = order.couponCode ? db.coupons.find((entry) => entry.code === order.couponCode) : null;
  if (coupon) coupon.usedCount = Math.max(0, coupon.usedCount + (cancelling ? -1 : 1));
}

/** Quién hace el cambio: el admin con sesión en la demo, o el cliente. */
function currentActor(fallback = "cliente"): string {
  return openStorage()?.getItem(ADMIN_SESSION_KEY) || fallback;
}

function logEvent(
  db: DemoDb,
  orderId: string,
  from: Order["status"] | null,
  to: Order["status"],
  actor: string,
  note = "",
): void {
  const event: OrderEvent = {
    id: crypto.randomUUID(),
    orderId,
    actor,
    fromStatus: from,
    toStatus: to,
    note: note.trim().slice(0, 300),
    createdAt: new Date().toISOString(),
  };
  db.orderEvents = [...(db.orderEvents ?? []), event];
}

/** Pedidos que no estaban en `known`: la base de las notificaciones entre pestañas. */
export function newOrderNotices(known: ReadonlySet<string>, orders: Order[]): NewOrderNotice[] {
  return orders
    .filter((order) => !known.has(order.id))
    .map((order) => ({ id: order.id, number: order.number, customerName: order.customerName, totalCents: order.totalCents }));
}

export function createDemoOrderRepository(store: DemoStore): OrderRepository {
  return {
    async list() {
      return [...store.read().orders].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    },
    async place(input) {
      const buyer = assertBuyer(input);
      const db = store.read();
      const methods = enabledPaymentMethods(payments, { cardEnabled: db.settings.cardEnabled });
      if (!methods.includes(buyer.paymentMethod)) {
        throw new Error("Ese método de pago no está disponible en esta tienda.");
      }
      const code = normalizeCode(buyer.couponCode ?? "");
      const coupon = code ? (db.coupons.find((entry) => entry.code === code) ?? null) : null;
      if (code && !coupon) throw new Error("Ese cupón no existe.");

      const priced = quote(db.products, buyer.items, shop, {
        shipping: db.settings.shipping,
        destination: { country: buyer.country, postalCode: buyer.postalCode },
        pickup: buyer.pickup,
        coupon,
      });
      adjustStock(
        db.products,
        priced.lines.map((line) => ({
          productId: line.product.id,
          variantId: line.variant?.id ?? null,
          qty: line.qty,
        })),
        -1,
      );
      if (coupon) coupon.usedCount += 1;

      const order: Order = {
        id: crypto.randomUUID(),
        number: nextNumber(db.orders),
        status: "nuevo",
        customerName: buyer.customerName,
        customerEmail: buyer.customerEmail,
        customerPhone: buyer.customerPhone,
        addressLine: buyer.addressLine,
        city: buyer.city,
        postalCode: buyer.postalCode,
        country: buyer.country,
        notes: buyer.notes,
        paymentMethod: buyer.paymentMethod,
        paymentRef: "",
        shippingMethod: buyer.pickup ? "recogida" : "envio",
        shippingZone: priced.shippingZone,
        couponCode: coupon?.code ?? "",
        subtotalCents: priced.subtotalCents,
        discountCents: priced.discountCents,
        shippingCents: priced.shippingCents,
        totalCents: priced.totalCents,
        costCents: priced.costCents,
        supplierRef: "",
        createdAt: new Date().toISOString(),
        returnRequest: null,
        trackingNumber: "",
        trackingUrl: "",
        trackingCarrier: "",
        supplierSentAt: null,
        items: priced.lines.map((line) => ({
          id: crypto.randomUUID(),
          productId: line.product.id,
          variantId: line.variant?.id ?? null,
          variantLabel: line.variant ? variantLabel(line.variant) : "",
          supplierId: line.product.supplierId,
          name: line.product.name,
          supplierSku: line.variant?.supplierSku ?? line.product.supplierSku,
          qty: line.qty,
          unitPriceCents: line.unitPriceCents,
          unitCostCents: line.unitCostCents,
        })),
      };
      db.orders.unshift(order);
      logEvent(db, order.id, null, "nuevo", "cliente");
      store.write(db);
      return order;
    },
    async lookup(number, email) {
      const order = store
        .read()
        .orders.find(
          (entry) =>
            entry.number.toUpperCase() === number.trim().toUpperCase() &&
            entry.customerEmail === email.trim().toLowerCase(),
        );
      return order ? toPublic(order) : null;
    },
    async update(id, patch) {
      const db = store.read();
      const order = db.orders.find((entry) => entry.id === id);
      if (!order) throw new Error("Ese pedido ya no está.");
      const changed = order.status !== patch.status;
      const note = patch.note ?? "";
      syncCancellation(db, order, patch.status);
      if (changed) logEvent(db, order.id, order.status, patch.status, currentActor("admin"), note);
      order.status = patch.status;
      order.supplierRef = patch.supplierRef.trim().slice(0, 80);
      if (patch.trackingNumber !== undefined) order.trackingNumber = patch.trackingNumber.trim().slice(0, 60);
      if (patch.trackingUrl !== undefined) order.trackingUrl = patch.trackingUrl.trim().slice(0, 300);
      if (patch.trackingCarrier !== undefined) order.trackingCarrier = patch.trackingCarrier.trim().slice(0, 60);
      store.write(db);
    },
    async requestReturn(number, email, input) {
      const request = normalizeReturnRequest(input);
      const db = store.read();
      const order = db.orders.find(
        (entry) =>
          entry.number.toUpperCase() === number.trim().toUpperCase() &&
          entry.customerEmail === email.trim().toLowerCase(),
      );
      if (!order) throw new Error("No encuentro un pedido con esos datos.");
      if (order.returnRequest) throw new Error("Ya hay una devolución pedida para este pedido.");
      if (!canRequestReturn(order.status)) {
        throw new Error("Solo se puede devolver un pedido que ya está entregado.");
      }
      order.returnRequest = {
        id: crypto.randomUUID(),
        reason: request.reason,
        comment: request.comment,
        status: "solicitada",
        note: "",
        createdAt: new Date().toISOString(),
        resolvedAt: null,
      };
      logEvent(db, order.id, order.status, "devolucion", order.customerEmail, request.comment);
      order.status = "devolucion";
      store.write(db);
    },
    async resolveReturn(orderId, decision, note) {
      const db = store.read();
      const order = db.orders.find((entry) => entry.id === orderId);
      if (!order?.returnRequest || order.returnRequest.status !== "solicitada") {
        throw new Error("Ese pedido no tiene una devolución pendiente.");
      }
      const refund = decision === "reembolsar";
      order.returnRequest.status = refund ? "reembolsada" : "rechazada";
      order.returnRequest.note = note.trim().slice(0, 300);
      order.returnRequest.resolvedAt = new Date().toISOString();
      logEvent(db, order.id, order.status, refund ? "reembolsado" : "entregado", currentActor("admin"), order.returnRequest.note);
      order.status = refund ? "reembolsado" : "entregado";
      store.write(db);
    },
    async events(orderId) {
      const all = store.read().orderEvents ?? [];
      return all.filter((event) => !orderId || event.orderId === orderId);
    },
    async getInvoice(orderId) {
      return (store.read().invoices ?? []).find((invoice) => invoice.orderId === orderId) ?? null;
    },
    async issueInvoice(orderId, vatBp) {
      const db = store.read();
      const order = db.orders.find((entry) => entry.id === orderId);
      if (!order) throw new Error("Ese pedido ya no está.");
      const invoices = db.invoices ?? [];
      const existing = invoices.find((invoice) => invoice.orderId === orderId);
      if (existing) return existing;
      if (!canInvoice(order.status)) throw new Error("Un pedido cancelado o reembolsado no se factura.");
      if (!Number.isInteger(vatBp) || vatBp < 0 || vatBp > 5000) throw new Error("El IVA no es válido.");
      const series = invoiceSeries(new Date());
      const invoice: Invoice = {
        id: crypto.randomUUID(),
        orderId,
        series,
        number: nextInvoiceNumber(invoices, series),
        vatBp,
        issuedAt: new Date().toISOString(),
      };
      // Registro de facturación encadenado con el anterior (ver docs/verifactu.md).
      const records = db.invoiceRecords ?? [];
      const issued = new Date(invoice.issuedAt);
      const record = await sealRecord(
        {
          issuerTaxId: brand.taxId,
          invoiceNumber: formatInvoiceNumber(invoice.series, invoice.number),
          issueDate: expeditionDate(issued),
          invoiceType: DEFAULT_INVOICE_TYPE,
          vatTotalCents: vatTotalOf(invoiceLines(order, vatBp).lines),
          grossTotalCents: order.totalCents,
          generatedAt: zonedTimestamp(issued),
        },
        records.reduce<(typeof records)[number] | null>((last, entry) => (!last || entry.seq > last.seq ? entry : last), null),
        { id: crypto.randomUUID(), invoiceId: invoice.id },
      );
      db.invoices = [...invoices, invoice];
      db.invoiceRecords = [...records, record];
      store.write(db);
      return invoice;
    },
    async sendToSupplier(orderId, supplierId) {
      const db = store.read();
      const order = db.orders.find((entry) => entry.id === orderId);
      if (!order) throw new Error("Ese pedido ya no está.");
      if (!order.items.some((item) => item.supplierId === supplierId)) throw new Error("Ese taller no tiene piezas en el pedido.");
      order.supplierSentAt = new Date().toISOString();
      store.write(db);
      return { sentAt: order.supplierSentAt, simulated: true };
    },
    async resendCustomerEmail() {
      return { simulated: true };
    },
    subscribeNew(onNew) {
      if (typeof window === "undefined") return () => undefined;
      const known = new Set(store.read().orders.map((order) => order.id));
      const handler = (event: StorageEvent) => {
        if (event.key !== DEMO_DB_KEY) return;
        const orders = store.read().orders;
        for (const notice of newOrderNotices(known, orders)) {
          known.add(notice.id);
          onNew(notice);
        }
      };
      window.addEventListener("storage", handler);
      return () => window.removeEventListener("storage", handler);
    },
  };
}
