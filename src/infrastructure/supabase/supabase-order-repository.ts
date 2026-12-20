import type { OrderRepository } from "@/application/ports/order-repository";
import { assertBuyer } from "@/domain/checkout/checkout";
import { normalizeReturnRequest } from "@/domain/order/returns";
import { supabase } from "./supabase-client";
import { raise } from "./supabase-errors";
import { toOrder, toPublicOrder, type LookupRow, type OrderRow } from "./supabase-rows";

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
      const { error } = await supabase()
        .from("orders")
        .update({ status: patch.status, supplier_ref: patch.supplierRef.trim().slice(0, 80) })
        .eq("id", id);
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
  };
}
