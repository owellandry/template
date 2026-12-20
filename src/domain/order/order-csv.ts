import type { Order } from "./order";

/** Excel en español abre bien el CSV con `;`, BOM UTF-8 y saltos CRLF. */
export const CSV_BOM = "\uFEFF";
export const CSV_SEPARATOR = ";";

/** Comillas dobles si hace falta; y se neutralizan fórmulas (=, +, -, @) para que Excel no las ejecute. */
export function csvField(value: string | number): string {
  let text = String(value);
  if (typeof value === "string" && /^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  if (/[";\r\n]/.test(text)) return `"${text.replaceAll('"', '""')}"`;
  return text;
}

/** Importe con coma decimal y sin símbolo: 1234 -> «12,34». */
export function csvMoney(cents: number): string {
  const sign = cents < 0 ? "-" : "";
  const abs = Math.abs(Math.round(cents));
  return `${sign}${Math.floor(abs / 100)},${String(abs % 100).padStart(2, "0")}`;
}

const header = [
  "Número",
  "Fecha",
  "Estado",
  "Cliente",
  "Correo",
  "Teléfono",
  "Dirección",
  "Código postal",
  "Ciudad",
  "País",
  "Pago",
  "Cupón",
  "Piezas",
  "Descuento",
  "Envío",
  "Total",
  "Coste",
  "Transportista",
  "Seguimiento",
];

export function ordersToCsv(orders: Order[]): string {
  const rows = orders.map((order) => [
    order.number,
    order.createdAt.slice(0, 10),
    order.status,
    order.customerName,
    order.customerEmail,
    order.customerPhone,
    order.addressLine,
    order.postalCode,
    order.city,
    order.country,
    order.paymentMethod,
    order.couponCode,
    csvMoney(order.subtotalCents),
    csvMoney(order.discountCents),
    csvMoney(order.shippingCents),
    csvMoney(order.totalCents),
    csvMoney(order.costCents),
    order.trackingCarrier,
    order.trackingNumber,
  ]);
  const lines = [header, ...rows].map((row) => row.map(csvField).join(CSV_SEPARATOR));
  return `${CSV_BOM}${lines.join("\r\n")}\r\n`;
}
