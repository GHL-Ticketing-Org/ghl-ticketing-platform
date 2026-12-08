// lib/ticket-message.ts
// ============================================================
// MENSAJE PREMIUM DE TICKETS (WhatsApp + respaldo manual)
//
// Una sola fuente de verdad para el texto que recibe el comprador:
//  + Parte 1: saludo con detalle de la compra y estado del pago.
//  + Parte 2: enlace(s) privado(s) del ticket / orden.
//
// Lo usan lib/confirm-order.ts (envío automático) y las páginas de
// detalle de orden (botón "Copiar Mensaje Completo"). Así el texto
// automático y el copiado manual son idénticos.
// ============================================================

import {
  buildPurchaseReceipt,
  buildReservationReceipt,
  isReservationReceipt,
  parseReceiptMoney,
} from "@/lib/whatsapp";

export const MAX_TICKET_LINKS_IN_MESSAGE = 10;

export type TicketMoney =
  | number
  | string
  | { toNumber: () => number }
  | null
  | undefined;

export interface TicketMessageItem {
  type?: string | null;
  quantity: number;
  unitPrice?: TicketMoney;
  subtotal?: TicketMoney;
  zone?: { name?: string | null } | null;
  product?: {
    /** Nombre visible personalizado para este evento. */
    customName?: string | null;
    catalogItem?: { name?: string | null } | null;
  } | null;
}

export interface TicketMessageTicket {
  code: string;
  /** Etiqueta visible: "Entrada VIP", "Voucher de Consumo", etc. */
  label: string;
  /** URL absoluta con token de acceso. */
  url: string;
}

export interface BuildTicketMessageInput {
  buyerName: string;
  status?: string | null;
  paymentType?: string | null;
  paymentPlan?: string | null;
  total: number;
  amountPaid: number;
  items: TicketMessageItem[];
  tickets?: TicketMessageTicket[];
  /** Enlace de la orden, usado cuando el evento no emite tickets. */
  orderUrl?: string | null;
  isFreeEntry?: boolean;
  /** Contexto de acceso. "RESERVATION" = reserva sin pago online. */
  accessModel?: string | null;
  /** Nombre del evento, para el mensaje de reserva. */
  eventTitle?: string | null;
}

export interface TicketMessageParts {
  part1: string;
  part2: string;
  /** Parte 1 + Parte 2 en un solo bloque (para copiar/pegar). */
  full: string;
  isPartial: boolean;
}

export function formatTicketMoney(value: number): string {
  return `S/ ${Number(value).toFixed(2)}`;
}

/**
 * Nombre comercial del ítem para el mensaje. Evita mostrar nombres
 * internos de zona en la kermés (FREE_ENTRY) y antepone "Entrada"
 * para que el texto se lea natural: "2x Entrada VIP".
 *
 * En la kermés el detalle debe mostrar el producto real que compró el
 * cliente ("Cerveza 330ml"), no un genérico "Consumo". Solo se usa
 * "Consumo" como respaldo cuando el ítem no tiene producto asociado.
 */
export function resolveTicketItemLabel(
  item: TicketMessageItem,
  isFreeEntry: boolean
): string {
  const productName =
    item.product?.customName?.trim() ||
    item.product?.catalogItem?.name?.trim();

  if (isFreeEntry) {
    return productName || "Consumo";
  }

  const zoneName = item.zone?.name?.trim();
  if (zoneName) {
    return /^entrada\b/i.test(zoneName) ? zoneName : `Entrada ${zoneName}`;
  }

  if (productName) return productName;

  return "Entrada";
}

export function resolveTicketItemLabels(
  items: TicketMessageItem[],
  isFreeEntry: boolean
): string[] {
  return items
    .filter((item) => item.quantity > 0)
    .map(
      (item) =>
        `${item.quantity}x ${resolveTicketItemLabel(item, isFreeEntry)}`
    );
}

function resolvePaymentPlan(input: BuildTicketMessageInput): string {
  return input.paymentType ?? input.paymentPlan ?? "FULL";
}

/**
 * Plan parcial cuando todavía queda saldo por cobrar. Una orden ya PAID
 * (aunque haya sido 50% + saldo) se comunica como pago total.
 */
function isPartialPayment(input: BuildTicketMessageInput): boolean {
  if (input.status === "PAID") return false;
  if (input.status === "PENDING_BALANCE") return true;
  return resolvePaymentPlan(input) !== "FULL";
}

/**
 * true cuando la orden es una reserva sin pago online
 * (accessModel RESERVATION o plan "EVENT" / pago 100% en puerta).
 */
export function isReservationMessage(
  input: Pick<
    BuildTicketMessageInput,
    "accessModel" | "paymentType" | "paymentPlan"
  >
): boolean {
  if (input.accessModel === "RESERVATION") return true;
  return (input.paymentType ?? input.paymentPlan) === "EVENT";
}

function buildLinkPart(
  input: BuildTicketMessageInput,
  buyerName: string
): string {
  const orderUrl = input.orderUrl?.trim();

  // Reserva: el enlace correcto es siempre el de la orden/reserva
  // (puede no existir ningún ticket todavía).
  if (isReservationMessage(input)) {
    return orderUrl ? `Aquí tienes tu enlace seguro:\n${orderUrl}` : "";
  }

  const header = `¡Listo, ${buyerName}! 👇`;
  const isPartial = isPartialPayment(input);

  // Pago parcial: el enlace correcto es la reserva (no el ticket).
  if (isPartial) {
    return orderUrl
      ? `${header}\n\nAquí tienes tu enlace seguro:\n${orderUrl}`
      : "";
  }

  // Orden determinista: el texto copiado manualmente debe coincidir
  // exactamente con el que envió el bot.
  const allTickets = [...(input.tickets ?? [])].sort(
    (a, b) => a.label.localeCompare(b.label) || a.code.localeCompare(b.code)
  );
  const visibleTickets = allTickets.slice(0, MAX_TICKET_LINKS_IN_MESSAGE);

  if (visibleTickets.length === 0) {
    return orderUrl
      ? `${header}\n\nAquí tienes tu enlace seguro:\n${orderUrl}`
      : "";
  }

  if (visibleTickets.length === 1 && allTickets.length === 1) {
    return `${header}\n\nAquí tienes tu enlace seguro:\n${visibleTickets[0].url}`;
  }

  const lines = visibleTickets.map(
    (ticket) => `🎟️ ${ticket.label} (${ticket.code})\n${ticket.url}`
  );

  const remaining = allTickets.length - visibleTickets.length;
  if (remaining > 0) {
    lines.push(`Y ${remaining} ticket(s) más, disponibles en tu correo.`);
  }

  return `${header}\n\nAquí tienes tus enlaces seguros:\n\n${lines.join(
    "\n\n"
  )}`;
}

export function buildTicketMessageParts(
  input: BuildTicketMessageInput
): TicketMessageParts {
  const isFreeEntry = input.isFreeEntry === true;
  const isPartial = isPartialPayment(input);
  const total = Math.max(Number(input.total) || 0, 0);
  const amountPaid = Math.min(
    Math.max(Number(input.amountPaid) || 0, 0),
    total
  );
  const buyerName = input.buyerName?.trim() || "cliente";

  // Recibo premium: misma función que usa el botón "Copiar Mensaje
  // Completo". Los importes se normalizan (Decimal/string/number) para
  // que nunca aparezca "undefined" ni "NaN".
  const receiptItems = input.items
    .filter((item) => Number(item.quantity) > 0)
    .map((item) => ({
      quantity: Number(item.quantity) || 0,
      name: resolveTicketItemLabel(item, isFreeEntry),
      unitPrice:
        item.unitPrice !== undefined && item.unitPrice !== null
          ? parseReceiptMoney(item.unitPrice)
          : undefined,
      subtotal: parseReceiptMoney(item.subtotal),
    }));

  const paymentType = input.paymentType ?? input.paymentPlan ?? null;
  const reservation = isReservationReceipt({
    accessModel: input.accessModel ?? null,
    paymentType,
  });

  // Reserva (pago en puerta): formato premium con detalle y resumen.
  // Es exactamente el mismo builder que usa el checkout y el respaldo
  // manual, así el texto enviado y el copiado son idénticos.
  const part1 = reservation
    ? buildReservationReceipt({
        buyerName,
        eventTitle: input.eventTitle ?? null,
        items: receiptItems,
        total,
        amountPaid,
      })
    : buildPurchaseReceipt({
        buyerName,
        items: receiptItems,
        total,
        amountPaid,
        isFreeEntry,
        accessModel: input.accessModel ?? null,
        paymentType,
        eventTitle: input.eventTitle ?? null,
      });

  const part2 = buildLinkPart(input, buyerName);

  return {
    part1,
    part2,
    full: part2 ? `${part1}\n\n${part2}` : part1,
    isPartial,
  };
}
