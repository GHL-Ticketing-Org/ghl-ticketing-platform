// lib/payment-proof-message.ts
// ============================================================
// MENSAJE DEL CLIENTE PARA WHATSAPP (FUENTE ÚNICA)
//
// Lo usan los tres puntos de entrada del checkout:
//   1. "Pagar por WhatsApp" (comprobante de pago) → CheckoutModal.
//   2. "Confirmar mi reserva" / "Reservar Consumo" → CheckoutModal.
//   3. Comprobante desde la página de la orden → app/orden/[code].
//
// Formato premium idéntico al recibo de confirmación: viñetas y
// secciones. Los `*` son marcadores de negrita de WhatsApp (no se
// muestran como caracteres): resaltan el detalle, el resumen y el
// código de orden.
// ============================================================

export interface OrderMessageItem {
  quantity: number;
  name: string;
}

export interface CustomerOrderMessageInput {
  orderCode: string;
  /** Monto total de la orden/reserva. */
  total: number;
  /** Productos y entradas reservados (cantidad + nombre visible). */
  items?: OrderMessageItem[];
  /**
   * Monto que el cliente está pagando/abonando ahora. Si es mayor que 0
   * y menor que el total, el resumen muestra el abono y el saldo real
   * en lugar de dar por hecho que todo se paga en puerta.
   */
  amountPaid?: number;
}

function roundMoney(value: number): number {
  const numeric = Number(value);
  return Number.isFinite(numeric) ? Math.round(numeric * 100) / 100 : 0;
}

function formatAmount(value: number): string {
  return `S/ ${roundMoney(value).toFixed(2)}`;
}

/**
 * Construye el mensaje que el cliente envía al negocio por WhatsApp.
 *
 * Formato (mismo para pago y para reserva):
 *
 *   ¡Hola! Quiero confirmar mi reserva en GHL Ticketing. 👋
 *
 *   *--- DETALLE DE MI RESERVA ---*
 *   • 2x Entrada VIP
 *
 *   *--- RESUMEN ---*
 *   *Total a pagar en puerta:* S/ 54.00
 *
 *   *Mi código de orden es:* GALA-2026-00001
 *
 *   Adjunto mi comprobante de pago.
 *
 * Reglas de WhatsApp: negritas con *texto* (sin espacios junto a los
 * asteriscos) y una línea en blanco entre secciones. Nunca se emite
 * un asterisco suelto.
 */
export function buildCustomerOrderMessage({
  orderCode,
  total,
  items = [],
  amountPaid,
}: CustomerOrderMessageInput): string {
  const safeTotal = Math.max(roundMoney(total), 0);
  const safePaid = Math.min(Math.max(roundMoney(amountPaid ?? 0), 0), safeTotal);
  const pendingBalance = roundMoney(Math.max(safeTotal - safePaid, 0));
  const code = orderCode?.trim() || "-";

  const detailLines = items
    .filter((item) => Number(item.quantity) > 0)
    .map((item) => {
      const quantity = Number(item.quantity);
      const name = item.name?.trim() || "Entrada";
      return `• ${quantity}x ${name}`;
    });

  if (detailLines.length === 0) {
    detailLines.push("• Mi reserva");
  }

  // Pago parcial: el resumen refleja el abono real y el saldo en puerta.
  const isPartialPayment = safePaid > 0.009 && pendingBalance > 0.009;

  const summaryLines = isPartialPayment
    ? [
        `*Total de la reserva:* ${formatAmount(safeTotal)}`,
        `*Abono ahora:* ${formatAmount(safePaid)}`,
        `*Saldo pendiente en puerta:* ${formatAmount(pendingBalance)}`,
      ]
    : [`*Total a pagar en puerta:* ${formatAmount(safeTotal)}`];

  return [
    "¡Hola! Quiero confirmar mi reserva en GHL Ticketing. 👋",
    "",
    "*--- DETALLE DE MI RESERVA ---*",
    ...detailLines,
    "",
    "*--- RESUMEN ---*",
    ...summaryLines,
    "",
    `*Mi código de orden es:* ${code}`,
    "",
    "Adjunto mi comprobante de pago.",
  ].join("\n");
}
