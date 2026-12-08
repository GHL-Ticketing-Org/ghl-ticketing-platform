// lib/confirm-order.ts
// ============================================================
// NÚCLEO DE CONFIRMACIÓN DE PAGO (sin NextAuth/Next request).
// Lo usa app/actions/confirm.ts (wrapper con requireRole) y el
// script E2E para probar el flujo sin contexto HTTP.
//
// + Verificación previa de tickets existentes (idempotencia).
// + updateMany atómico: previene doble confirmación concurrente.
// + Plan FULL: genera tickets/vouchers y envía el correo con QRs.
// + Plan HALF / CUSTOM: registra el pago inicial, deja la orden en
//   PENDING_BALANCE y envía igualmente los QRs. El saldo se cobra
//   en puerta con confirmOrderFinalBalance.
// + AuditLog forense y sincronización con Google Sheets.
// ============================================================

import { prisma } from "@/lib/prisma";
import { Prisma, OrderStatus } from "@prisma/client";
import { signQrToken } from "@/lib/qr";
import { sendTicketsEmail } from "@/app/actions/email";
import { runAfterResponse } from "@/lib/after-response";
import { getPeruDate } from "@/lib/dates";
import { syncOrderToSheetsById } from "@/lib/google-sheets";
import type { SyncOrderAuditContext } from "@/lib/google-sheets";
import { buildOrderUrl, buildTicketUrl, buildTicketQrUrl } from "@/lib/access-tokens";
import { getPublicAppUrl } from "@/lib/app-url";
import { sendWhatsAppNotification } from "@/lib/whatsapp";
import type { WhatsAppSendResult } from "@/lib/whatsapp";
import { buildTicketMessageParts } from "@/lib/ticket-message";
import {
  formatTicketCode,
  formatVoucherCode,
  getEventYear,
  resolveEventPrefix,
} from "@/lib/codes";

export interface ConfirmOrderInput {
  orderId: string;
  code: string;
  actorId: string;
  ipAddress: string;
  userAgent: string;
}

export interface ConfirmFinalBalanceInput {
  orderId: string;
  actorId: string;
  ipAddress: string;
  userAgent: string;
}

export interface ConfirmOrderSuccess {
  success: true;
  alreadyConfirmed?: boolean;
  /** true cuando correo/WhatsApp/Sheets quedaron en segundo plano. */
  notificationQueued?: boolean;
  emailSent?: boolean;
  emailSkipped?: boolean;
  isConsumptionOnly?: boolean;
  emailError?: string;
  accessModel?: string;
  paymentType?: string;
  paymentPlan?: string;
  pendingBalance?: number;
  whatsappSent?: boolean;
  whatsappSkipped?: boolean;
  whatsappError?: string;
}

export type ConfirmOrderResult = ConfirmOrderSuccess | { error: string };

export interface ConfirmReservationInput {
  orderId: string;
  actorId: string;
  ipAddress: string;
  userAgent: string;
}

export interface ConfirmReservationSuccess {
  success: true;
  alreadyConfirmed?: boolean;
  /** true cuando correo/WhatsApp/Sheets quedaron en segundo plano. */
  notificationQueued?: boolean;
  emailSent?: boolean;
  emailSkipped?: boolean;
  emailError?: string;
  whatsappSent?: boolean;
  whatsappSkipped?: boolean;
  whatsappError?: string;
  /** Enlace seguro de la reserva (para el botón "Ver mi reserva"). */
  orderUrl: string;
}

export type ConfirmReservationResult =
  | ConfirmReservationSuccess
  | { error: string };

function roundMoney(value: number): number {
  return Math.round(value * 100) / 100;
}

type PaymentType = "FULL" | "HALF" | "CUSTOM" | "EVENT";

function resolvePaymentType(order: {
  paymentType?: string | null;
  paymentPlan?: string | null;
}): PaymentType {
  const raw = order.paymentType ?? order.paymentPlan ?? "FULL";
  return raw === "HALF" || raw === "CUSTOM" || raw === "EVENT" ? raw : "FULL";
}

/**
 * Monto del primer pago acordado. Para CUSTOM usamos el valor guardado
 * en checkout; si faltara (datos legados), el mínimo del 20%.
 */
function resolveInitialPaymentAmount(
  order: {
    initialPaymentAmount?: Prisma.Decimal | null;
    amountPaid?: Prisma.Decimal | null;
  },
  paymentType: PaymentType,
  total: number
): number {
  if (paymentType === "HALF") return roundMoney(total / 2);
  if (paymentType === "EVENT") return 0;
  if (paymentType === "CUSTOM") {
    const stored = Number(order.initialPaymentAmount ?? 0);
    if (stored > 0) return roundMoney(Math.min(stored, total));
    const paid = Number(order.amountPaid ?? 0);
    if (paid > 0) return roundMoney(Math.min(paid, total));
    return roundMoney(total * 0.2);
  }
  return total;
}

// ============================================================
// NOTIFICACIÓN POR WHATSAPP (BOT BAILEYS)
// Se dispara después de enviar el correo. Si el bot está apagado
// o falla, solo se registra en consola: nunca rompe la confirmación.
// ============================================================

interface WhatsAppNotifyOutcome {
  sent: boolean;
  skipped: boolean;
  error?: string;
}

function getAppUrl(): string {
  return getPublicAppUrl();
}

/** Los pies de foto de WhatsApp tienen un límite menor que el texto. */
const MAX_WHATSAPP_CAPTION_LENGTH = 1000;

function truncateWhatsAppCaption(text: string): string {
  if (text.length <= MAX_WHATSAPP_CAPTION_LENGTH) return text;

  const cut = text.slice(0, MAX_WHATSAPP_CAPTION_LENGTH);
  const lastBreak = cut.lastIndexOf("\n");
  const safeCut = lastBreak > 0 ? cut.slice(0, lastBreak) : cut;

  return `${safeCut.trimEnd()}\n…`;
}

/**
 * Avisa al comprador por WhatsApp con el recibo premium y, en un
 * segundo mensaje aparte, el enlace de acceso. Dos llamadas separadas
 * evitan que WhatsApp marque el envío como SPAM.
 *
 * El texto se construye con lib/ticket-message.ts, la misma fuente que
 * usa el botón "Copiar Mensaje Completo" del panel de administración.
 * El segundo envío usa split:false para que el bot NO vuelva a partir
 * el enlace (la división ya la hizo la app con pausas humanas).
 */
async function notifyTicketsByWhatsApp(
  orderId: string
): Promise<WhatsAppNotifyOutcome> {
  try {
    const order = await loadOrder(orderId);

    if (!order) {
      return { sent: false, skipped: true, error: "Orden no encontrada." };
    }

    const phone =
      order.buyerPhone?.trim() || order.user?.phone?.trim();
    if (!phone) {
      console.log(
        `[whatsapp] Orden ${order.code}: sin teléfono de contacto. Mensaje omitido.`
      );
      return { sent: false, skipped: true };
    }

    const appUrl = getAppUrl();
    const isFreeEntry = order.event.accessModel === "FREE_ENTRY";
    const tickets = [...order.tickets].sort((a, b) =>
      a.zone.name.localeCompare(b.zone.name)
    );

    const message = buildTicketMessageParts({
      buyerName: order.buyerName,
      status: order.status,
      paymentType: order.paymentType,
      paymentPlan: order.paymentPlan,
      total: Number(order.total),
      amountPaid: Number(order.amountPaid),
      items: order.items,
      isFreeEntry,
      accessModel: order.event.accessModel,
      eventTitle: order.event.title,
      tickets: tickets.map((ticket) => ({
        code: ticket.code,
        label: isFreeEntry ? "Voucher de Consumo" : ticket.zone.name,
        url: `${appUrl}${buildTicketUrl(ticket.code)}`,
      })),
      orderUrl: `${appUrl}${buildOrderUrl(order.code)}`,
    });

    // ── Mensaje 1: Recibo detallado (sin enlaces) ──
    const receiptResult = await sendWhatsAppNotification(phone, message.part1);

    // ── Mensaje 2: QR real (imagen con el enlace como pie de foto) ──
    // Se envía aunque el recibo falle: el acceso es lo más importante.
    const firstTicket = tickets[0];
    const qrImageUrl = firstTicket
      ? `${appUrl}${buildTicketQrUrl(firstTicket.code)}`
      : undefined;
    const linkText = qrImageUrl
      ? truncateWhatsAppCaption(message.part2)
      : message.part2;

    let linkResult: WhatsAppSendResult = linkText
      ? await sendWhatsAppNotification(phone, linkText, {
          split: false,
          imageUrl: qrImageUrl,
        })
      : { success: false, skipped: true };

    // Si la imagen no se pudo enviar (URL no accesible o bot sin soporte
    // de imágenes), se reintenta el enlace como texto para no dejar al
    // comprador sin acceso.
    if (qrImageUrl && linkText && !linkResult.success && !linkResult.skipped) {
      const textFallback = await sendWhatsAppNotification(phone, linkText, {
        split: false,
      });
      if (textFallback.success) {
        linkResult = textFallback;
      }
    }

    const errors = [receiptResult.error, linkResult.error].filter(
      (value): value is string => Boolean(value)
    );

    return {
      sent: receiptResult.success === true && linkResult.success === true,
      skipped: !receiptResult.success && !linkResult.success,
      error: errors.length > 0 ? errors.join(" | ") : undefined,
    };
  } catch (error: unknown) {
    const message =
      error instanceof Error ? error.message : String(error ?? "desconocido");
    console.error(
      `[whatsapp] Error inesperado preparando el mensaje de tickets: ${message}`
    );
    return { sent: false, skipped: false, error: message };
  }
}

function loadOrder(orderId: string) {
  return prisma.order.findUnique({
    where: { id: orderId },
    include: {
      items: {
        include: {
          zone: true,
          product: { include: { catalogItem: true } },
        },
      },
      event: true,
      user: { select: { phone: true } },
      tickets: {
        include: { zone: true },
      },
    },
  });
}

/**
 * Genera los tickets/voucher de una orden pagada. Idempotente:
 * si ya existen tickets, solo asegura que estén en VALID.
 */
async function provisionOrderTickets(
  orderId: string
): Promise<{ error?: string }> {
  const order = await loadOrder(orderId);

  if (!order) {
    return { error: "Error interno: orden no encontrada al generar tickets." };
  }

  const eventPrefix = resolveEventPrefix(order.event.prefix, order.event.slug);
  const eventYear = getEventYear(order.event.startsAt);

  try {
    await prisma.$transaction(async (tx) => {
      // Serializa la emisión de códigos por evento para que el MAX real no
      // sea leído por dos confirmaciones simultáneas.
      await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext(${order.eventId}))::text AS lock`;

      const existingTickets = await tx.ticket.findMany({
        where: { orderId: order.id },
      });

      if (existingTickets.length > 0) {
        await tx.ticket.updateMany({
          where: { orderId: order.id, status: { not: "VALID" } },
          data: { status: "VALID" },
        });
        console.log(
          `[confirmPayment] Orden ${order.code}: Se encontraron ${existingTickets.length} tickets existentes. Estado asegurado a VALID sin duplicar.`
        );
        return;
      }

      // RESERVATION no emite tickets de zona.
      if (order.event.accessModel === "RESERVATION") {
        console.log(
          `[confirmPayment] Orden ${order.code}: RESERVATION sin tickets de zona.`
        );
        return;
      }

      if (order.event.accessModel === "FREE_ENTRY") {
        let consumptionZone = await tx.eventZone.findFirst({
          where: { eventId: order.eventId, isActive: true },
        });

        if (!consumptionZone) {
          consumptionZone = await tx.eventZone.create({
            data: {
              eventId: order.eventId,
              name: "CONSUMO GENERAL",
              price: 0,
              capacity: 99999,
              type: "CONSUMO",
              isActive: true,
            },
          });
        }

        // El voucher es único por orden: mismo correlativo que la orden
        // (ORD-...-00020 -> VCH-...-00020), sin desfase entre códigos.
        // El contador es independiente por evento y, si el código de orden
        // no se puede leer, se toma el último VCH real del evento (no un
        // conteo, que se desfasa al eliminar registros).
        const orderSequenceFromCode = Number(order.code.split("-").pop());
        const voucherCodePrefix = `VCH-${eventPrefix}-${eventYear}-`;
        const lastVoucher = await tx.ticket.findFirst({
          where: {
            order: { eventId: order.eventId },
            code: { startsWith: voucherCodePrefix },
          },
          orderBy: { code: "desc" },
          select: { code: true },
        });
        const lastVoucherSequence = lastVoucher
          ? Number(lastVoucher.code.slice(voucherCodePrefix.length)) || 0
          : 0;
        const voucherSequence =
          Number.isFinite(orderSequenceFromCode) && orderSequenceFromCode > 0
            ? orderSequenceFromCode
            : lastVoucherSequence + 1;
        const voucherCode = formatVoucherCode(
          eventPrefix,
          eventYear,
          voucherSequence
        );
        const token = await signQrToken({
          ticketCode: voucherCode,
          orderCode: order.code,
          eventId: order.eventId,
          zoneId: consumptionZone.id,
        });

        await tx.ticket.create({
          data: {
            code: voucherCode,
            qrPayload: token,
            orderId: order.id,
            zoneId: consumptionZone.id,
            ownerName: order.buyerName,
            ownerEmail: order.buyerEmail,
            status: "VALID",
            notes: "VOUCHER_CONSUMO_KERMES",
          },
        });
        console.log(
          `[confirmPayment] Orden ${order.code}: Voucher de consumo generado ${voucherCode}.`
        );
        return;
      }

      if (order.event.accessModel === "TICKETED") {
        // Contador exacto: último sufijo real del evento + 1.
        const ticketCodePrefix = `${eventPrefix}-${eventYear}-`;
        const lastTicket = await tx.ticket.findFirst({
          where: {
            order: { eventId: order.eventId },
            code: { startsWith: ticketCodePrefix },
          },
          orderBy: { code: "desc" },
          select: { code: true },
        });
        const ticketSequenceBase = lastTicket
          ? Number(lastTicket.code.slice(ticketCodePrefix.length)) || 0
          : 0;
        let ticketSequenceCursor = 0;

        for (const item of order.items) {
          if (item.type === "TICKET" && item.zoneId) {
            for (let i = 0; i < item.quantity; i++) {
              ticketSequenceCursor += 1;
              const ticketCode = formatTicketCode(
                eventPrefix,
                eventYear,
                ticketSequenceBase + ticketSequenceCursor
              );
              const token = await signQrToken({
                ticketCode,
                orderCode: order.code,
                eventId: order.eventId,
                zoneId: item.zoneId,
              });

              await tx.ticket.create({
                data: {
                  code: ticketCode,
                  qrPayload: token,
                  orderId: order.id,
                  zoneId: item.zoneId,
                  ownerName: order.buyerName,
                  ownerEmail: order.buyerEmail,
                  status: "VALID",
                },
              });
            }
          }
        }
        console.log(
          `[confirmPayment] Orden ${order.code}: Procesamiento de tickets finalizado.`
        );
      }
    });

    return {};
  } catch (txError: unknown) {
    console.error("[confirmPayment] Error al procesar tickets:", txError);
    return {
      error: `Pago confirmado, pero error al procesar tickets: ${
        (txError as Error)?.message || "desconocido"
      }`,
    };
  }
}

async function writeAuditLog(params: {
  actorId: string;
  action: string;
  orderId: string;
  before: Prisma.InputJsonValue;
  after: Prisma.InputJsonValue;
  ipAddress: string;
  userAgent: string;
}) {
  try {
    await prisma.auditLog.create({
      data: {
        actorId: params.actorId,
        action: params.action,
        entity: "Order",
        entityId: params.orderId,
        before: params.before,
        after: params.after,
        ipAddress: params.ipAddress,
        userAgent: params.userAgent,
      },
    });
  } catch (auditErr) {
    console.error(`[confirmPayment] AuditLog ${params.action} falló (no crítico):`, auditErr);
  }
}

async function syncOrderToSheets(
  orderId: string,
  estado: "PENDIENTE" | "PAGADO",
  audit?: SyncOrderAuditContext
) {
  try {
    const synced = await syncOrderToSheetsById(orderId, estado, audit);
    if (synced) {
      console.log(
        `[confirmPayment] Sheets actualizado a ${estado} para orden ${orderId}.`
      );
    }
  } catch (sheetsErr: unknown) {
    console.error(
      "[confirmPayment] Error sincronizando Sheets:",
      (sheetsErr as Error)?.message
    );
  }
}

interface ConfirmationFollowUp {
  emailSent: boolean;
  emailSkipped: boolean;
  isConsumptionOnly: boolean;
  emailError?: string;
  whatsappSent: boolean;
  whatsappSkipped: boolean;
  whatsappError?: string;
}

/**
 * Notificaciones posteriores a la confirmación (correo con QRs,
 * WhatsApp y Google Sheets). Se ejecutan con `after()` para que la
 * aprobación de la compra responda de inmediato al coordinador.
 *
 * Devuelve el resultado para que, en contextos sin request scope
 * (scripts E2E), se pueda reportar el mismo payload de antes.
 */
async function deliverConfirmationNotifications(
  orderId: string,
  estado: "PENDIENTE" | "PAGADO",
  audit?: SyncOrderAuditContext
): Promise<ConfirmationFollowUp> {
  const outcome: ConfirmationFollowUp = {
    emailSent: false,
    emailSkipped: false,
    isConsumptionOnly: false,
    whatsappSent: false,
    whatsappSkipped: false,
  };

  // Google Sheets se ejecuta PRIMERO y de inmediato (después de responder).
  // No espera al SMTP ni a WhatsApp: así la réplica queda en < 3 s aunque
  // el correo o el bot tarden.
  await syncOrderToSheets(orderId, estado, audit);

  try {
    const emailResult = await sendTicketsEmail(orderId, true);
    outcome.emailSent = emailResult.success === true;
    outcome.emailSkipped = !!emailResult.skipped;
    outcome.isConsumptionOnly = !!emailResult.isConsumptionOnly;

    if (!emailResult.success && emailResult.error) {
      outcome.emailError = emailResult.error;
    }

    if (emailResult.success) {
      const sentTime = getPeruDate();
      await prisma.emailLog.updateMany({
        where: { orderId, status: "SENT", sentAt: null },
        data: { sentAt: sentTime },
      });
    }

    console.log(
      `[confirmPayment] Correo de tickets para orden ${orderId}:`,
      emailResult
    );

    if (emailResult.success && !emailResult.skipped) {
      const whatsapp = await notifyTicketsByWhatsApp(orderId);
      outcome.whatsappSent = whatsapp.sent;
      outcome.whatsappSkipped = whatsapp.skipped;
      outcome.whatsappError = whatsapp.error;
      console.log(
        `[confirmPayment] WhatsApp para orden ${orderId}:`,
        whatsapp
      );
    }
  } catch (emailErr: unknown) {
    outcome.emailError = (emailErr as Error)?.message;
    console.error(
      "[confirmPayment] Error inesperado en las notificaciones:",
      emailErr
    );
  }

  return outcome;
}

// ============================================================
// CONFIRMAR PAGO (ADELANTO O TOTAL)
// ============================================================
export async function confirmOrderPayment(
  input: ConfirmOrderInput
): Promise<ConfirmOrderResult> {
  const { orderId, actorId, ipAddress, userAgent } = input;

  const order = await loadOrder(orderId);
  if (!order) {
    return { error: "Orden no encontrada." };
  }

  const paymentType = resolvePaymentType(order);
  const isPartial = paymentType !== "FULL";
  const fullTotal = Number(order.total);
  const initialPaymentAmount = resolveInitialPaymentAmount(
    order,
    paymentType,
    fullTotal
  );
  const confirmedAt = getPeruDate();

  // ✅ ATOMIC IDEMPOTENCY GUARD:
  // updateMany solo actualiza si la orden sigue en un estado confirmable.
  const guard = await prisma.order.updateMany({
    where: {
      id: orderId,
      status: { in: ["PENDING", "AWAITING_CONFIRMATION"] },
    },
    data: isPartial
      ? {
          status: "PENDING_BALANCE",
          amountPaid: initialPaymentAmount,
          paymentType,
          paymentPlan: paymentType,
          paidAt: confirmedAt,
          confirmedById: actorId,
          paymentValidatedAt: confirmedAt,
        }
      : {
          status: "PAID",
          amountPaid: fullTotal,
          paymentType,
          paymentPlan: paymentType,
          paidAt: confirmedAt,
          confirmedById: actorId,
          paymentValidatedAt: confirmedAt,
        },
  });

  if (guard.count === 0) {
    // Autorreparación: si la orden ya estaba confirmada pero quedó con
    // amountPaid incompleto (datos legados), regularizamos el monto cobrado.
    const current = await prisma.order.findUnique({
      where: { id: orderId },
      select: {
        status: true,
        amountPaid: true,
        total: true,
        paymentPlan: true,
        paymentType: true,
        initialPaymentAmount: true,
      },
    });

    if (current?.status === "PAID") {
      const expectedPaid = Number(current.total);
      if (Number(current.amountPaid) < expectedPaid - 0.009) {
        await prisma.order.update({
          where: { id: orderId },
          data: { amountPaid: expectedPaid },
        });
        console.warn(
          `[confirmPayment] Orden ${orderId}: amountPaid regularizado a ${expectedPaid} (estado PAID).`
        );
      }
    } else if (current?.status === "PENDING_BALANCE") {
      const expectedPaid = resolveInitialPaymentAmount(
        current,
        resolvePaymentType(current),
        Number(current.total)
      );
      if (Number(current.amountPaid) < expectedPaid - 0.009) {
        await prisma.order.update({
          where: { id: orderId },
          data: { amountPaid: expectedPaid },
        });
        console.warn(
          `[confirmPayment] Orden ${orderId}: pago inicial regularizado a ${expectedPaid} (estado PENDING_BALANCE).`
        );
      }
    }

    console.log(`[confirmPayment] Orden ${orderId} ya estaba confirmada. Skipping.`);
    return { success: true, alreadyConfirmed: true };
  }

  // ── PAGO PARCIAL (50% O PERSONALIZADO): QRs + saldo en puerta ──
  if (isPartial) {
    const pendingBalance = roundMoney(fullTotal - initialPaymentAmount);

    // Los tickets ya se crearon en el checkout; esta llamada es
    // idempotente y garantiza que existan también para órdenes legadas.
    const provision = await provisionOrderTickets(orderId);
    if (provision.error) {
      return { error: provision.error };
    }

    await writeAuditLog({
      actorId,
      action: "CONFIRM_DEPOSIT",
      orderId,
      before: { status: "AWAITING_CONFIRMATION" },
      after: {
        status: "PENDING_BALANCE",
        total: fullTotal,
        amountPaid: initialPaymentAmount,
        pendingBalance,
        paymentType,
        paymentPlan: paymentType,
        confirmedById: actorId,
        paymentValidatedAt: confirmedAt.toISOString(),
      },
      ipAddress,
      userAgent,
    });

    // Sheets va primero y de inmediato; correo/WhatsApp después.
    const followUp = await runAfterResponse(() =>
      deliverConfirmationNotifications(orderId, "PENDIENTE", {
        actorId,
        ipAddress,
        userAgent,
        action: "CONFIRM_DEPOSIT",
        before: { status: order.status, amountPaid: Number(order.amountPaid) },
        after: {
          status: "PENDING_BALANCE",
          amountPaid: initialPaymentAmount,
          pendingBalance,
          paymentType,
        },
      })
    );

    console.log(
      `[confirmPayment] Orden ${order.code}: pago ${paymentType} de S/ ${initialPaymentAmount.toFixed(
        2
      )} registrado. Notificaciones en cola. Saldo pendiente S/ ${pendingBalance.toFixed(2)}.`
    );

    return {
      success: true,
      accessModel: order.event.accessModel,
      paymentType,
      paymentPlan: paymentType,
      pendingBalance,
      ...(followUp.deferred
        ? { notificationQueued: true }
        : {
            emailSent: followUp.result.emailSent,
            emailSkipped: followUp.result.emailSkipped,
            isConsumptionOnly: followUp.result.isConsumptionOnly,
            emailError: followUp.result.emailError,
            whatsappSent: followUp.result.whatsappSent,
            whatsappSkipped: followUp.result.whatsappSkipped,
            whatsappError: followUp.result.whatsappError,
          }),
    };
  }

  // ── PLAN 100%: generar tickets y enviar QRs ────────────────
  const provision = await provisionOrderTickets(orderId);
  if (provision.error) {
    return { error: provision.error };
  }

  await writeAuditLog({
    actorId,
    action: "CONFIRM_PAYMENT",
    orderId,
    before: { status: "AWAITING_CONFIRMATION" },
    after: {
      status: "PAID",
      total: fullTotal,
      amountPaid: fullTotal,
      paymentPlan: paymentType,
      paymentMethod: order.paymentMethod,
      paymentRef: order.paymentRef,
      confirmedById: actorId,
      paymentValidatedAt: confirmedAt.toISOString(),
    },
    ipAddress,
    userAgent,
  });

  // Sheets va primero y de inmediato; correo/WhatsApp después.
  const followUp = await runAfterResponse(() =>
    deliverConfirmationNotifications(orderId, "PAGADO", {
      actorId,
      ipAddress,
      userAgent,
      action: "CONFIRM_PAYMENT",
      before: { status: order.status, amountPaid: Number(order.amountPaid) },
      after: { status: "PAID", amountPaid: fullTotal, pendingBalance: 0 },
    })
  );

  console.log(
    `[confirmPayment] Orden ${order.code}: pago total registrado. Notificaciones en cola.`
  );

  return {
    success: true,
    accessModel: order.event.accessModel,
    paymentType,
    paymentPlan: paymentType,
    pendingBalance: 0,
    ...(followUp.deferred
      ? { notificationQueued: true }
      : {
          emailSent: followUp.result.emailSent,
          emailSkipped: followUp.result.emailSkipped,
          isConsumptionOnly: followUp.result.isConsumptionOnly,
          emailError: followUp.result.emailError,
          whatsappSent: followUp.result.whatsappSent,
          whatsappSkipped: followUp.result.whatsappSkipped,
          whatsappError: followUp.result.whatsappError,
        }),
  };
}

// ============================================================
// CONFIRMAR RESERVA (SIN COBRO ONLINE)
//
// Flujo "reservar y pagar en el evento": el cliente no ha pagado
// nada (amountPaid = 0). Confirmar la reserva NO registra dinero:
//  + deja la orden en PENDING_BALANCE (100% pendiente en puerta),
//  + normaliza el plan a EVENT (aunque la orden sea legada),
//  + marca paymentValidatedAt como sello de "reserva confirmada",
//  + anula expiresAt (la reserva vale hasta el día del evento),
//  + dispara correo + WhatsApp + Sheets con el texto de reserva.
// ============================================================
export async function confirmReservationOrder(
  input: ConfirmReservationInput
): Promise<ConfirmReservationResult> {
  const { orderId, actorId, ipAddress, userAgent } = input;

  const order = await loadOrder(orderId);
  if (!order) {
    return { error: "Orden no encontrada." };
  }

  const paymentType = resolvePaymentType(order);
  const isReservation =
    order.event.accessModel === "RESERVATION" || paymentType === "EVENT";

  if (!isReservation) {
    return {
      error:
        "Esta orden no es una reserva con pago en puerta. Usa «Confirmar Pago».",
    };
  }

  const orderUrl = buildOrderUrl(order.code);

  if (order.status === "PAID") {
    return { error: "La orden ya está pagada. No requiere confirmación de reserva." };
  }

  const blockedStatuses: OrderStatus[] = [
    "CANCELLED",
    "REFUNDED",
    "EXPIRED",
    "FAILED",
  ];
  if (blockedStatuses.includes(order.status)) {
    return {
      error: "La orden está cancelada o expirada. No se puede confirmar la reserva.",
    };
  }

  // Idempotente: si la reserva ya fue confirmada, no se reenvía nada.
  if (order.status === "PENDING_BALANCE" && order.paymentValidatedAt) {
    return { success: true, alreadyConfirmed: true, orderUrl };
  }

  const confirmedAt = getPeruDate();

  const guard = await prisma.order.updateMany({
    where: {
      id: orderId,
      status: { in: ["PENDING", "AWAITING_CONFIRMATION", "PENDING_BALANCE"] },
      paymentValidatedAt: null,
    },
    data: {
      status: "PENDING_BALANCE",
      // Una reserva siempre se cobra al 100% en la puerta. Normaliza
      // órdenes legadas que nacieron como FULL.
      paymentType: "EVENT",
      paymentPlan: "EVENT",
      initialPaymentAmount: 0,
      // amountPaid NO se toca: el cliente no ha pagado nada.
      paymentValidatedAt: confirmedAt,
      confirmedById: actorId ?? null,
      // El cron de expiración solo toca PENDING/AWAITING_CONFIRMATION,
      // pero dejamos constancia explícita de que la reserva no expira.
      expiresAt: null,
    },
  });

  if (guard.count === 0) {
    const current = await prisma.order.findUnique({
      where: { id: orderId },
      select: { status: true, paymentValidatedAt: true },
    });

    if (current?.status === "PENDING_BALANCE" && current.paymentValidatedAt) {
      return { success: true, alreadyConfirmed: true, orderUrl };
    }

    return {
      error:
        "No se pudo confirmar la reserva. Recarga la página e inténtalo de nuevo.",
    };
  }

  await writeAuditLog({
    actorId,
    action: "CONFIRM_RESERVATION",
    orderId,
    before: {
      status: order.status,
      amountPaid: Number(order.amountPaid),
      paymentType,
    },
    after: {
      status: "PENDING_BALANCE",
      amountPaid: 0,
      paymentType: "EVENT",
      paymentPlan: "EVENT",
      paymentValidatedAt: confirmedAt.toISOString(),
      confirmedById: actorId ?? null,
    },
    ipAddress,
    userAgent,
  });

  console.log(
    `[confirmReservation] Orden ${order.code}: reserva confirmada sin cobro (saldo S/ ${Number(
      order.total
    ).toFixed(2)} en puerta).`
  );

  // Sheets va primero y de inmediato; correo/WhatsApp después.
  const followUp = await runAfterResponse(() =>
    deliverConfirmationNotifications(orderId, "PENDIENTE", {
      actorId,
      ipAddress,
      userAgent,
      action: "CONFIRM_RESERVATION",
      before: {
        status: order.status,
        amountPaid: Number(order.amountPaid),
        paymentType,
      },
      after: {
        status: "PENDING_BALANCE",
        amountPaid: Number(order.amountPaid),
        pendingBalance: Number(order.total) - Number(order.amountPaid),
        paymentType: "EVENT",
        paymentPlan: "EVENT",
      },
    })
  );

  return {
    success: true,
    orderUrl,
    ...(followUp.deferred
      ? { notificationQueued: true }
      : {
          emailSent: followUp.result.emailSent,
          emailSkipped: followUp.result.emailSkipped,
          emailError: followUp.result.emailError,
          whatsappSent: followUp.result.whatsappSent,
          whatsappSkipped: followUp.result.whatsappSkipped,
          whatsappError: followUp.result.whatsappError,
        }),
  };
}

// ============================================================
// COBRAR SALDO FINAL EN PUERTA (PAGO PARCIAL: 50% O PERSONALIZADO)
// Los QRs ya fueron emitidos; aquí se marca la orden como PAID y se
// reenvían los enlaces de los tickets al cliente.
// ============================================================
export async function confirmOrderFinalBalance(
  input: ConfirmFinalBalanceInput
): Promise<ConfirmOrderResult> {
  const { orderId, actorId, ipAddress, userAgent } = input;

  const order = await loadOrder(orderId);
  if (!order) {
    return { error: "Orden no encontrada." };
  }

  const paymentType = resolvePaymentType(order);
  const fullTotal = Number(order.total);
  const paidSoFar = Number(order.amountPaid);
  const pendingBalance = roundMoney(Math.max(fullTotal - paidSoFar, 0));
  const hasOutstandingBalance = pendingBalance > 0.009;

  if (order.status === "PAID") {
    if (paidSoFar < fullTotal - 0.009) {
      await prisma.order.update({
        where: { id: orderId },
        data: { amountPaid: fullTotal },
      });
      console.warn(
        `[confirmFinalBalance] Orden ${order.code}: amountPaid regularizado a ${fullTotal} (estado PAID).`
      );
    }
    return { success: true, alreadyConfirmed: true };
  }

  // El pago parcial se detecta por el tipo de pago, pero también por la
  // diferencia real entre lo pagado y el total: hay órdenes legadas o
  // mal etiquetadas como FULL que sí tienen saldo pendiente. Si hay
  // diferencia, se permite cobrar el saldo y marcarla como PAID.
  if (paymentType === "FULL" && !hasOutstandingBalance) {
    return { error: "Esta orden no tiene un plan de pago parcial." };
  }

  const collectableStatuses: OrderStatus[] = [
    "PENDING_BALANCE",
    "PENDING",
    "AWAITING_CONFIRMATION",
  ];
  if (!collectableStatuses.includes(order.status)) {
    return {
      error:
        "La orden no está en un estado que permita cobrar el saldo. Recarga la página e inténtalo de nuevo.",
    };
  }

  const finalAmountPaid = roundMoney(paidSoFar + pendingBalance);
  const confirmedAt = getPeruDate();

  const guard = await prisma.order.updateMany({
    where: { id: orderId, status: { in: collectableStatuses } },
    data: {
      status: "PAID",
      amountPaid: finalAmountPaid,
      // paidAt = fecha del pago FINAL. paymentValidatedAt se conserva tal
      // como quedó al validar el adelanto: es la "Fecha de Adelanto" que
      // reportan Sheets y el detalle de la orden.
      paidAt: confirmedAt,
      confirmedById: actorId,
    },
  });

  if (guard.count === 0) {
    const current = await prisma.order.findUnique({
      where: { id: orderId },
      select: { status: true },
    });
    if (current?.status === "PAID") {
      return { success: true, alreadyConfirmed: true };
    }
    return { error: "No se pudo registrar el saldo final. Recarga la página e inténtalo de nuevo." };
  }

  const provision = await provisionOrderTickets(orderId);
  if (provision.error) {
    return { error: provision.error };
  }

  await writeAuditLog({
    actorId,
    action: "CONFIRM_FINAL_BALANCE",
    orderId,
    before: { status: order.status, amountPaid: paidSoFar },
    after: {
      status: "PAID",
      total: fullTotal,
      amountPaid: finalAmountPaid,
      pendingBalance: 0,
      paymentType,
      paymentPlan: paymentType,
      confirmedById: actorId,
      finalPaymentAt: confirmedAt.toISOString(),
    },
    ipAddress,
    userAgent,
  });

  // Sheets va primero y de inmediato; correo/WhatsApp después.
  const followUp = await runAfterResponse(() =>
    deliverConfirmationNotifications(orderId, "PAGADO", {
      actorId,
      ipAddress,
      userAgent,
      action: "CONFIRM_FINAL_BALANCE",
      before: { status: order.status, amountPaid: paidSoFar },
      after: {
        status: "PAID",
        amountPaid: finalAmountPaid,
        pendingBalance: 0,
      },
    })
  );

  console.log(
    `[confirmFinalBalance] Orden ${order.code}: saldo de S/ ${pendingBalance.toFixed(
      2
    )} cobrado. Notificaciones en cola.`
  );

  return {
    success: true,
    accessModel: order.event.accessModel,
    paymentType,
    paymentPlan: paymentType,
    pendingBalance: 0,
    ...(followUp.deferred
      ? { notificationQueued: true }
      : {
          emailSent: followUp.result.emailSent,
          emailSkipped: followUp.result.emailSkipped,
          isConsumptionOnly: followUp.result.isConsumptionOnly,
          emailError: followUp.result.emailError,
          whatsappSent: followUp.result.whatsappSent,
          whatsappSkipped: followUp.result.whatsappSkipped,
          whatsappError: followUp.result.whatsappError,
        }),
  };
}
