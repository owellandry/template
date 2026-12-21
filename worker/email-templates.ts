/** Plantillas de emails transaccionales: funciones puras, HTML + texto, en español. */

export const ORDER_EMAIL_EVENTS = [
  "pedido_confirmado",
  "pago_recibido",
  "pedido_enviado",
  "pedido_entregado",
  "devolucion_recibida",
  "recordatorio_pago",
] as const;
export type OrderEmailEvent = (typeof ORDER_EMAIL_EVENTS)[number];

export function isOrderEmailEvent(value: unknown): value is OrderEmailEvent {
  return typeof value === "string" && (ORDER_EMAIL_EVENTS as readonly string[]).includes(value);
}

export type OrderEmailItem = { name: string; qty: number; unitPriceCents: number };

export type OrderEmailData = {
  number: string;
  customerName: string;
  items: OrderEmailItem[];
  subtotalCents: number;
  shippingCents: number;
  totalCents: number;
  currency: string;
  paymentMethod: string;
  trackingNumber?: string;
  trackingUrl?: string;
  carrier?: string;
};

export type EmailBrand = {
  name: string;
  supportEmail: string;
  siteUrl: string;
  bankHolder?: string;
  bankIban?: string;
};

export type RenderedEmail = { subject: string; html: string; text: string };

export function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

export function formatMoney(cents: number, currency: string): string {
  try {
    return new Intl.NumberFormat("es-ES", { style: "currency", currency }).format(cents / 100);
  } catch {
    return `${(cents / 100).toFixed(2)} ${currency}`;
  }
}

function firstName(name: string): string {
  return name.trim().split(/\s+/)[0] || "";
}

function safeUrl(url: string | undefined): string | null {
  if (!url) return null;
  try {
    const parsed = new URL(url);
    return parsed.protocol === "https:" || parsed.protocol === "http:" ? parsed.toString() : null;
  } catch {
    return null;
  }
}

type Copy = { subject: string; title: string; intro: string[]; showItems: boolean };

function copyFor(event: OrderEmailEvent, order: OrderEmailData, brand: EmailBrand): Copy {
  switch (event) {
    case "pedido_confirmado": {
      const intro = ["Hemos recibido tu pedido y ya estamos con él."];
      if (order.paymentMethod === "transferencia") {
        intro.push(
          brand.bankIban
            ? `Para completarlo, haz la transferencia de ${formatMoney(order.totalCents, order.currency)} a ${brand.bankHolder ? `${brand.bankHolder}, ` : ""}IBAN ${brand.bankIban}, indicando el número ${order.number}.`
            : `Para completarlo, haz la transferencia de ${formatMoney(order.totalCents, order.currency)} indicando el número ${order.number}.`,
        );
      } else if (order.paymentMethod === "contra_entrega") {
        intro.push(`Pagarás ${formatMoney(order.totalCents, order.currency)} al recibirlo.`);
      }
      return { subject: `Pedido ${order.number} recibido`, title: "Gracias por tu pedido", intro, showItems: true };
    }
    case "pago_recibido":
      return {
        subject: `Pago recibido del pedido ${order.number}`,
        title: "Hemos recibido tu pago",
        intro: ["Tu pago está confirmado. Empezamos a preparar el envío y te avisaremos cuando salga."],
        showItems: true,
      };
    case "pedido_enviado": {
      const intro = ["Tu pedido ya está en camino."];
      if (order.trackingNumber) {
        intro.push(`Número de seguimiento${order.carrier ? ` (${order.carrier})` : ""}: ${order.trackingNumber}.`);
      }
      return { subject: `Tu pedido ${order.number} va en camino`, title: "Tu pedido ha salido", intro, showItems: false };
    }
    case "pedido_entregado":
      return {
        subject: `Pedido ${order.number} entregado`,
        title: "Tu pedido ha llegado",
        intro: ["Según nuestros datos, el pedido ya está en tus manos. Si algo no está bien, escríbenos y lo arreglamos."],
        showItems: false,
      };
    case "recordatorio_pago":
      return {
        subject: `Tu pedido ${order.number} sigue pendiente de pago`,
        title: "Tu pedido está pendiente de pago",
        intro: [
          `Todavía no hemos recibido el pago de ${formatMoney(order.totalCents, order.currency)}.`,
          brand.bankIban
            ? `Puedes hacer la transferencia a ${brand.bankHolder ? `${brand.bankHolder}, ` : ""}IBAN ${brand.bankIban}, indicando el número ${order.number}.`
            : `Indica el número ${order.number} al hacer el pago.`,
          "Si ya lo has hecho, ignora este mensaje: lo confirmaremos en cuanto lo veamos.",
        ],
        showItems: false,
      };
    case "devolucion_recibida":
      return {
        subject: `Devolución del pedido ${order.number} recibida`,
        title: "Hemos recibido tu devolución",
        intro: ["Revisaremos el paquete y te avisaremos cuando el reembolso esté en marcha."],
        showItems: true,
      };
  }
}

/** Genera asunto, HTML y texto plano de un evento de pedido. */
export function renderOrderEmail(event: OrderEmailEvent, order: OrderEmailData, brand: EmailBrand): RenderedEmail {
  const copy = copyFor(event, order, brand);
  const greeting = firstName(order.customerName) ? `Hola, ${firstName(order.customerName)}.` : "Hola.";
  const trackUrl = safeUrl(order.trackingUrl);
  const orderUrl = safeUrl(`${brand.siteUrl.replace(/\/+$/, "")}/seguimiento`);

  const textLines = [greeting, "", ...copy.intro];
  if (event === "pedido_enviado" && trackUrl) textLines.push(`Sigue el envío aquí: ${trackUrl}`);
  if (copy.showItems) {
    textLines.push("", "Tu pedido:");
    for (const item of order.items) {
      textLines.push(`- ${item.qty} x ${item.name}: ${formatMoney(item.unitPriceCents * item.qty, order.currency)}`);
    }
    textLines.push(
      `Envío: ${formatMoney(order.shippingCents, order.currency)}`,
      `Total: ${formatMoney(order.totalCents, order.currency)}`,
    );
  }
  if (orderUrl) textLines.push("", `Consulta tu pedido ${order.number} en ${orderUrl}`);
  textLines.push("", `Si necesitas ayuda, escríbenos a ${brand.supportEmail}.`, "", brand.name);

  const rows = copy.showItems
    ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:16px 0;border-collapse:collapse">${order.items
        .map(
          (item) =>
            `<tr><td style="padding:6px 0;border-bottom:1px solid #eee">${item.qty} × ${escapeHtml(item.name)}</td><td style="padding:6px 0;border-bottom:1px solid #eee;text-align:right">${escapeHtml(formatMoney(item.unitPriceCents * item.qty, order.currency))}</td></tr>`,
        )
        .join(
          "",
        )}<tr><td style="padding:6px 0">Envío</td><td style="padding:6px 0;text-align:right">${escapeHtml(formatMoney(order.shippingCents, order.currency))}</td></tr><tr><td style="padding:6px 0"><strong>Total</strong></td><td style="padding:6px 0;text-align:right"><strong>${escapeHtml(formatMoney(order.totalCents, order.currency))}</strong></td></tr></table>`
    : "";
  const track =
    event === "pedido_enviado" && trackUrl
      ? `<p><a href="${escapeHtml(trackUrl)}" style="color:#7a3b1d">Seguir el envío</a></p>`
      : "";
  const link = orderUrl
    ? `<p>Consulta tu pedido <strong>${escapeHtml(order.number)}</strong> en <a href="${escapeHtml(orderUrl)}" style="color:#7a3b1d">${escapeHtml(orderUrl)}</a>.</p>`
    : "";

  const html = `<!doctype html><html lang="es"><body style="margin:0;background:#faf7f2;font-family:Arial,Helvetica,sans-serif;color:#2b2623"><div style="max-width:560px;margin:0 auto;padding:24px"><h1 style="font-size:22px;margin:0 0 16px">${escapeHtml(copy.title)}</h1><p>${escapeHtml(greeting)}</p>${copy.intro.map((line) => `<p>${escapeHtml(line)}</p>`).join("")}${track}${rows}${link}<p style="color:#6b625b;font-size:13px">Si necesitas ayuda, escríbenos a <a href="mailto:${escapeHtml(brand.supportEmail)}" style="color:#7a3b1d">${escapeHtml(brand.supportEmail)}</a>.</p><p style="color:#6b625b;font-size:13px">${escapeHtml(brand.name)}</p></div></body></html>`;

  return { subject: `${copy.subject} · ${brand.name}`, html, text: textLines.join("\n") };
}

export type SupplierOrderData = {
  orderNumber: string;
  supplierName: string;
  shipTo: { name: string; address: string; postalCode: string; city: string; country: string; phone?: string };
  customerEmail: string;
  items: Array<{ sku: string; name: string; variantLabel?: string; qty: number }>;
  notes?: string;
};

/** Email de pedido al taller. No lleva precios de venta ni publicidad de otra tienda. */
export function renderSupplierOrderEmail(data: SupplierOrderData, brand: EmailBrand): RenderedEmail {
  const lines = data.items.map(
    (item) => `${item.sku} · ${item.name}${item.variantLabel ? ` (${item.variantLabel})` : ""} · x${item.qty}`,
  );
  const address = [
    data.shipTo.name,
    data.shipTo.address,
    `${data.shipTo.postalCode} ${data.shipTo.city}`.trim(),
    data.shipTo.country,
  ].filter(Boolean);
  const text = [
    `Hola, ${data.supplierName}.`,
    "",
    `Pedido ${data.orderNumber} de ${brand.name}. Enviar a:`,
    ...address,
    ...(data.shipTo.phone ? [`Teléfono: ${data.shipTo.phone}`] : []),
    `Correo del cliente: ${data.customerEmail}`,
    "",
    "Piezas:",
    ...lines.map((line) => `- ${line}`),
    "",
    data.notes ? `Nota del cliente: ${data.notes}` : "Sin nota del cliente.",
    "No incluyas el precio de venta ni publicidad de otra tienda.",
    "",
    `Cuando salga el paquete, respóndenos a ${brand.supportEmail} con el número de seguimiento.`,
    "",
    brand.name,
  ].join("\n");
  const html = `<!doctype html><html lang="es"><body style="margin:0;background:#faf7f2;font-family:Arial,Helvetica,sans-serif;color:#2b2623"><div style="max-width:560px;margin:0 auto;padding:24px"><h1 style="font-size:20px;margin:0 0 16px">Pedido ${escapeHtml(data.orderNumber)}</h1><p>Hola, ${escapeHtml(data.supplierName)}.</p><p><strong>Enviar a:</strong><br>${address.map(escapeHtml).join("<br>")}${data.shipTo.phone ? `<br>Teléfono: ${escapeHtml(data.shipTo.phone)}` : ""}<br>Correo del cliente: ${escapeHtml(data.customerEmail)}</p><p><strong>Piezas:</strong></p><ul>${lines.map((line) => `<li>${escapeHtml(line)}</li>`).join("")}</ul><p>${data.notes ? `Nota del cliente: ${escapeHtml(data.notes)}` : "Sin nota del cliente."}</p><p>No incluyas el precio de venta ni publicidad de otra tienda.</p><p style="color:#6b625b;font-size:13px">Cuando salga el paquete, respóndenos a <a href="mailto:${escapeHtml(brand.supportEmail)}" style="color:#7a3b1d">${escapeHtml(brand.supportEmail)}</a> con el número de seguimiento.</p><p style="color:#6b625b;font-size:13px">${escapeHtml(brand.name)}</p></div></body></html>`;
  return { subject: `Pedido ${data.orderNumber} · ${brand.name}`, html, text };
}

/** Email de doble opt-in de la newsletter: enlace para confirmar y enlace de baja. */
export function renderNewsletterConfirmEmail(brand: EmailBrand, confirmUrl: string, unsubscribeUrl: string): RenderedEmail {
  const confirm = safeUrl(confirmUrl);
  const unsubscribe = safeUrl(unsubscribeUrl);
  if (!confirm) throw new Error("URL de confirmación no válida");
  const text = [
    "Hola.",
    "",
    `Pediste recibir las novedades de ${brand.name}. Para confirmar tu correo, abre este enlace:`,
    confirm,
    "",
    "Si no fuiste tú, ignora este mensaje: no te apuntaremos.",
    ...(unsubscribe ? ["", `Si quieres darte de baja en cualquier momento: ${unsubscribe}`] : []),
    "",
    brand.name,
  ].join("\n");
  const html = `<!doctype html><html lang="es"><body style="margin:0;background:#faf7f2;font-family:Arial,Helvetica,sans-serif;color:#2b2623"><div style="max-width:560px;margin:0 auto;padding:24px"><h1 style="font-size:22px;margin:0 0 16px">Confirma tu correo</h1><p>Hola.</p><p>Pediste recibir las novedades de ${escapeHtml(brand.name)}. Pulsa el botón para confirmar tu correo.</p><p><a href="${escapeHtml(confirm)}" style="display:inline-block;background:#2b2623;color:#fff;padding:12px 20px;border-radius:6px;text-decoration:none">Confirmar mi correo</a></p><p style="color:#6b625b;font-size:13px">Si no fuiste tú, ignora este mensaje: no te apuntaremos.</p>${unsubscribe ? `<p style="color:#6b625b;font-size:13px"><a href="${escapeHtml(unsubscribe)}" style="color:#7a3b1d">Darme de baja</a></p>` : ""}<p style="color:#6b625b;font-size:13px">${escapeHtml(brand.name)}</p></div></body></html>`;
  return { subject: `Confirma tu correo · ${brand.name}`, html, text };
}
