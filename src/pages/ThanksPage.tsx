import { useState } from "react";
import { Link, useLocation, useParams } from "react-router-dom";
import { brand } from "@/lib/brand";
import { paymentLabel, statusMeta } from "@/lib/labels";
import { LAST_ORDER_KEY } from "@/lib/shop";
import { euros } from "@/lib/text";
import { useTitle } from "@/lib/title";
import type { Order } from "@/lib/types";

function readStored(number: string | undefined): Order | null {
  if (!number) return null;
  const fromState = (history.state as { usr?: { order?: Order } } | null)?.usr?.order;
  if (fromState?.number === number) return fromState;
  try {
    const raw = sessionStorage.getItem(LAST_ORDER_KEY);
    if (!raw) return null;
    const order = JSON.parse(raw) as Order;
    return order.number === number ? order : null;
  } catch {
    return null;
  }
}

export function ThanksPage() {
  const { number } = useParams();
  const location = useLocation();
  const stateOrder = (location.state as { order?: Order } | null)?.order;
  const [order] = useState<Order | null>(() =>
    stateOrder && stateOrder.number === number ? stateOrder : readStored(number),
  );
  useTitle("Pedido anotado");

  if (!order) {
    return (
      <div className="wrap page narrow">
        <h1>Pedido {number}</h1>
        <p>Si acabas de comprarlo en este navegador, recarga desde el seguimiento con tu correo.</p>
        <Link to="/seguimiento">Seguir un pedido</Link>
      </div>
    );
  }

  return (
    <div className="wrap page narrow">
      <p className="eyebrow">Pedido anotado</p>
      <h1>{order.number}</h1>
      <p className="lede">
        {order.customerName}, lo mandaremos a {order.city}. Estado: {statusMeta[order.status].label}.
      </p>
      <div className="summary">
        <p>
          <span>Pago</span>
          <span>{paymentLabel[order.paymentMethod]}</span>
        </p>
        <p>
          <span>Total</span>
          <span>{euros(order.totalCents)}</span>
        </p>
        <ul>
          {order.items.map((item) => (
            <li key={item.id}>
              <span>
                {item.name} × {item.qty}
              </span>
            </li>
          ))}
        </ul>
      </div>
      {order.paymentMethod === "transferencia" ? (
        <div className="note-card">
          <h2>Transferencia</h2>
          <p>
            Titular: {brand.bankHolder}
            <br />
            IBAN: {brand.bankIban}
            <br />
            Concepto: {order.number}
            <br />
            Importe: {euros(order.totalCents)}
          </p>
          <p className="muted">El taller no recibe el pedido hasta que este pago entra. Cambia el IBAN en src/lib/brand.ts.</p>
        </div>
      ) : (
        <div className="note-card">
          <h2>Contra entrega</h2>
          <p>Ten {euros(order.totalCents)} a mano cuando llegue el paquete.</p>
        </div>
      )}
      <p>
        <Link to="/seguimiento">Consultar el estado más tarde</Link>
      </p>
    </div>
  );
}
