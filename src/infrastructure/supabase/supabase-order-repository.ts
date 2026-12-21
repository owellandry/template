import { brand } from "@/domain/shared/brand";
import type { OrderRepository } from "@/application/ports/order-repository";
import { assertBuyer } from "@/domain/checkout/checkout";
import { normalizeReturnRequest } from "@/domain/order/returns";
import { adminPost } from "./admin-api";
import { supabase } from "./supabase-client";
import { raise } from "./supabase-errors";
import {
  toInvoice,
  toNewOrderNotice,
  toOrder,
  toOrderEvent,
  toPublicOrder,
  type InvoiceRow,
  type LookupRow,
  type OrderEventRow,
  type OrderRow,
} from "./supabase-rows";

export function createSupabaseOrderRepository(): OrderRepository {
  return {
    async list() {
      const { data, error } = await supabase()
        .from("orders")
        .select("*, order_items(*), order_returns(*)")
        .order("created_at", { ascending: false });
      raise(error);
      return ((data ?? []) as OrderRow[]).map(toOrder);
    },
    async place(input) {
      const buyer = assertBuyer(input);
      const { data, error } = await supabase().rpc("place_order", {
        payload: {
          customer_name: buyer.customerName,
          customer_email: buyer.customerEmail,
          customer_phone: buyer.customerPhone,
          address_line: buyer.addressLine,
          city: buyer.city,
          postal_code: buyer.postalCode,
          country: buyer.country,
          notes: buyer.notes,
          payment_method: buyer.paymentMethod,
          shipping_method: buyer.pickup ? "recogida" : "envio",
          coupon_code: buyer.couponCode ?? "",
          items: buyer.items.map((item) => ({
            product_id: item.productId,
            variant_id: item.variantId ?? null,
            qty: item.qty,
          })),
        },
      });
      raise(error);
      return toOrder(data as OrderRow);
    },
    async lookup(number, email) {
      const { data, error } = await supabase().rpc("lookup_order", {
        p_number: number,
        p_email: email,
      });
      raise(error);
      if (!data) return null;
      return toPublicOrder(data as LookupRow);
    },
    async update(id, patch) {
      const note = patch.note ?? "";
      // El cambio de estado va por RPC: deja quién, cuándo y el motivo en order_events.
      const changed = await supabase().rpc("change_order_status", {
        p_order_id: id,
        p_status: patch.status,
        p_note: note.trim().slice(0, 300),
      });
      raise(changed.error);
      const values: Record<string, unknown> = { supplier_ref: patch.supplierRef.trim().slice(0, 80) };
      if (patch.trackingNumber !== undefined) values.tracking_number = patch.trackingNumber.trim().slice(0, 60);
      if (patch.trackingUrl !== undefined) values.tracking_url = patch.trackingUrl.trim().slice(0, 300);
      if (patch.trackingCarrier !== undefined) values.tracking_carrier = patch.trackingCarrier.trim().slice(0, 60);
      const { error } = await supabase().from("orders").update(values).eq("id", id);
      raise(error);
    },
    async requestReturn(number, email, input) {
      const request = normalizeReturnRequest(input);
      const { error } = await supabase().rpc("request_return", {
        p_number: number,
        p_email: email,
        p_reason: request.reason,
        p_comment: request.comment,
      });
      raise(error);
    },
    async resolveReturn(orderId, decision, note) {
      const { error } = await supabase().rpc("resolve_return", {
        p_order_id: orderId,
        p_decision: decision,
        p_note: note.trim().slice(0, 300),
      });
      raise(error);
    },
    async events(orderId) {
      let query = supabase().from("order_events").select("*").order("created_at", { ascending: true });
      query = orderId ? query.eq("order_id", orderId) : query.limit(5000);
      const { data, error } = await query;
      raise(error);
      return ((data ?? []) as OrderEventRow[]).map(toOrderEvent);
    },
    async getInvoice(orderId) {
      const { data, error } = await supabase().from("invoices").select("*").eq("order_id", orderId).maybeSingle();
      raise(error);
      return data ? toInvoice(data as InvoiceRow) : null;
    },
    async issueInvoice(orderId, vatBp) {
      const { data, error } = await supabase().rpc("issue_invoice", { p_order_id: orderId, p_vat_bp: vatBp, p_issuer_nif: brand.taxId });
      raise(error);
      return toInvoice(data as InvoiceRow);
    },
    async sendToSupplier(orderId, supplierId) {
      const result = await adminPost<{ sentAt: string }>("/api/emails/supplier-order", { orderId, supplierId });
      return { sentAt: result.sentAt, simulated: false };
    },
    async resendCustomerEmail(orderId, event) {
      await adminPost("/api/admin/emails/order-event", { orderId, event });
      return { simulated: false };
    },
    subscribeNew(onNew) {
      const client = supabase();
      const channel = client
        .channel("orders-nuevos")
        .on("postgres_changes", { event: "INSERT", schema: "public", table: "orders" }, (payload) => {
          const notice = toNewOrderNotice(payload.new as Partial<OrderRow>);
          if (notice) onNew(notice);
        })
        .subscribe();
      return () => {
        void client.removeChannel(channel);
      };
    },
  };
}
