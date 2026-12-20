import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  escapeHtml,
  formatMoney,
  ORDER_EMAIL_EVENTS,
  renderOrderEmail,
  type EmailBrand,
  type OrderEmailData,
} from "../worker/email-templates";

const brand: EmailBrand = {
  name: "Casa Lote",
  supportEmail: "hola@casalote.example",
  siteUrl: "https://tienda.example/",
  bankHolder: "Casa Lote SL",
  bankIban: "ES91 2100 0418 4502 0005 1332",
};

const order: OrderEmailData = {
  number: "CL-1001",
  customerName: "<b>Ana</b> Ruiz",
  items: [
    { name: "Lámpara \"Luna\" & co", qty: 2, unitPriceCents: 2500 },
    { name: "Taza", qty: 1, unitPriceCents: 990 },
  ],
  subtotalCents: 5990,
  shippingCents: 490,
  totalCents: 6480,
  currency: "EUR",
  paymentMethod: "transferencia",
  trackingNumber: "ES123456789",
  trackingUrl: "https://correos.example/track/ES123456789",
  carrier: "Correos",
};

describe("emails: plantillas", () => {
  it("cada evento genera asunto, HTML y texto en español con el número de pedido", () => {
    for (const event of ORDER_EMAIL_EVENTS) {
      const email = renderOrderEmail(event, order, brand);
      assert.ok(email.subject.includes("CL-1001"), `${event}: asunto`);
      assert.ok(email.subject.endsWith("· Casa Lote"));
      assert.ok(email.html.startsWith("<!doctype html>"));
      assert.match(email.html, /lang="es"/);
      assert.ok(email.text.includes("hola@casalote.example"));
      assert.ok(email.text.includes("Casa Lote"));
    }
  });

  it("la confirmación con transferencia incluye IBAN, importe y líneas", () => {
    const email = renderOrderEmail("pedido_confirmado", order, brand);
    assert.ok(email.text.includes("ES91 2100 0418 4502 0005 1332"));
    assert.ok(email.text.includes("Casa Lote SL"));
    assert.match(email.text, /2 x Lámpara/);
    assert.match(email.text, /Total: 64,80/);
    assert.ok(email.html.includes("64,80"));
  });

  it("contra entrega no pide IBAN", () => {
    const email = renderOrderEmail("pedido_confirmado", { ...order, paymentMethod: "contra_entrega" }, brand);
    assert.ok(!email.text.includes("IBAN"));
    assert.match(email.text, /al recibirlo/);
  });

  it("el envío muestra el número de seguimiento y el enlace", () => {
    const email = renderOrderEmail("pedido_enviado", order, brand);
    assert.ok(email.text.includes("ES123456789"));
    assert.ok(email.text.includes("(Correos)"));
    assert.ok(email.text.includes("https://correos.example/track/ES123456789"));
    assert.ok(email.html.includes('href="https://correos.example/track/ES123456789"'));
  });

  it("sin seguimiento no inventa datos y descarta enlaces peligrosos", () => {
    const bare = renderOrderEmail("pedido_enviado", { ...order, trackingNumber: undefined, trackingUrl: undefined }, brand);
    assert.ok(!bare.text.includes("seguimiento:"));
    const evil = renderOrderEmail("pedido_enviado", { ...order, trackingUrl: "javascript:alert(1)" }, brand);
    assert.ok(!evil.html.includes("javascript:"));
  });

  it("escapa el HTML de los datos del cliente y del producto", () => {
    const email = renderOrderEmail("pago_recibido", order, brand);
    assert.ok(!email.html.includes("<b>Ana</b>"));
    assert.ok(email.html.includes("&lt;b&gt;"));
    assert.ok(email.html.includes("&quot;Luna&quot; &amp; co"));
  });

  it("devolución, entrega y recordatorio tienen su propio texto", () => {
    assert.match(renderOrderEmail("devolucion_recibida", order, brand).subject, /Devolución/);
    assert.match(renderOrderEmail("pedido_entregado", order, brand).text, /ya está en tus manos/);
    assert.match(renderOrderEmail("recordatorio_pago", order, brand).text, /Todavía no hemos recibido el pago/);
  });

  it("utilidades: escapeHtml y formatMoney", () => {
    assert.equal(escapeHtml(`<a href="x">'&</a>`), "&lt;a href=&quot;x&quot;&gt;&#39;&amp;&lt;/a&gt;");
    assert.match(formatMoney(1990, "EUR"), /19,90/);
    assert.equal(formatMoney(1990, "XXXX!"), "19.90 XXXX!");
  });
});
