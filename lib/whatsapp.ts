// lib/whatsapp.ts
// ============================================================
// 1) Mensaje pre-armado de WhatsApp para el checkout (PR-4).
// 2) Cliente del microservicio whatsapp-bot (Baileys) para
//    notificar los tickets al confirmar el pago.
// ============================================================

import { normalizePhoneNumber } from "@/lib/phone";
import { formatLimaDateTime } from "@/lib/dates";

export interface WhatsAppItem {
  quantity: number;
  name: string;
  unitPrice: number;
  subtotal: number;
}

export interface WhatsAppMessageInput {
  buyerName: string;
  buyerDocument?: string | null;
  buyerEmail: string;
  eventTitle: string;
  eventDate: Date;
  items: WhatsAppItem[];
  total: number;
  amountDue?: number;
  paymentType?: "FULL" | "HALF" | "CUSTOM" | "EVENT";
  paymentPlan?: "FULL" | "HALF" | "CUSTOM" | "EVENT";
  orderCode: string;
  accessModel?: "TICKETED" | "FREE_ENTRY" | "RESERVATION";
}

export function formatMoney(value: number): string {
  return `S/ ${Number(value).toFixed(2)}`;
}

export function formatEventDatePeru(date: Date): string {
  // Fuente única: lib/dates.ts (America/Lima).
  return formatLimaDateTime(date);
}

// ============================================================
// RECIBO PREMIUM (fuente única de verdad)
//
// Formato exacto que recibe el comprador por WhatsApp y que copia
// el respaldo manual del panel:
//
//   ¡Hola *Adonny*! 👋
//
//   Tu reserva para *Kermés Familiar con Pachamanca* está confirmada. 🎟️
//
//   *--- DETALLE DE TU RESERVA ---*
//   • 1x Consumo (S/ 15.00)
//
//   *--- RESUMEN ---*
//   *Total de la reserva:* S/ 107.00
//   *Abonado hasta ahora:* S/ 107.00
//   ⚠️ *Saldo pendiente:* S/ 0.00
//
//   Deberás pagarlo en la puerta el día del evento.
//
//   _En un momento te envío el enlace seguro a tu reserva._
//
// Reglas del formato WhatsApp:
//  · Negritas con *texto* (sin espacios pegados a los asteriscos).
//  · Nunca una línea con un asterisco suelto.
//  · Saltos de línea reales (\n), una línea en blanco entre secciones.
//
// Se toleran valores Prisma.Decimal, string o number para que el
// recibo nunca muestre "undefined" ni "NaN".
// ============================================================

export type ReceiptMoney =
  | number
  | string
  | { toNumber: () => number }
  | null
  | undefined;

/** Convierte cualquier valor monetario (Decimal, string, number) a number. */
export function parseReceiptMoney(value: ReceiptMoney): number {
  if (value === null || value === undefined) return 0;

  if (typeof value === "object") {
    try {
      const parsed = value.toNumber();
      return Number.isFinite(parsed) ? parsed : 0;
    } catch {
      return 0;
    }
  }

  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

export interface ReceiptItemInput {
  quantity: number;
  /** Nombre visible: "Entrada VIP", "Consumo", etc. */
  name?: string | null;
  /** Precio unitario (lo que se muestra entre paréntesis). */
  unitPrice?: ReceiptMoney;
  /** Alternativa si no hay unitPrice: subtotal / cantidad. */
  subtotal?: ReceiptMoney;
}

export interface PurchaseReceiptInput {
  buyerName?: string | null;
  items: ReceiptItemInput[];
  total: ReceiptMoney;
  amountPaid: ReceiptMoney;
  isFreeEntry?: boolean;
  /** "TICKETED" | "FREE_ENTRY" | "RESERVATION" */
  accessModel?: string | null;
  /** "FULL" | "HALF" | "CUSTOM" | "EVENT" */
  paymentType?: string | null;
  eventTitle?: string | null;
}

/**
 * true cuando la compra es una reserva sin pago online ("pago en puerta").
 * El texto no debe hablar de importes pagados: el cliente aún no
 * ha desembolsado nada.
 */
export function isReservationReceipt(
  input: Pick<PurchaseReceiptInput, "accessModel" | "paymentType">
): boolean {
  return input.accessModel === "RESERVATION" || input.paymentType === "EVENT";
}

export interface ReservationReceiptInput {
  buyerName?: string | null;
  eventTitle?: string | null;
  items: ReceiptItemInput[];
  total: ReceiptMoney;
  /** Monto realmente abonado. En una reserva sin pago online es 0. */
  amountPaid: ReceiptMoney;
  /** Código de orden, solo para el mensaje de respaldo del checkout. */
  orderCode?: string | null;
}

/**
 * Mensaje premium de reserva (fuente única).
 *
 * Formato solicitado por operaciones: saludo con negrita real, detalle
 * con viñetas y resumen financiero en secciones separadas por líneas
 * en blanco. El saldo SIEMPRE se calcula como total - amountPaid, por
 * lo que una reserva sin abono muestra el total como saldo pendiente.
 *
 * Whatsapp: los `*` abrazan el texto sin espacios (`*Total:*`) para
 * que se rendericen como negrita; jamás se emite un `*` suelto.
 */
export function buildReservationReceipt(
  input: ReservationReceiptInput
): string {
  const buyerName = input.buyerName?.trim() || "cliente";
  const total = Math.max(parseReceiptMoney(input.total), 0);
  const amountPaid = Math.min(
    Math.max(parseReceiptMoney(input.amountPaid), 0),
    total
  );
  const pendingBalance = Math.max(total - amountPaid, 0);
  const eventName = input.eventTitle?.trim();

  const detailLines = input.items
    .filter((item) => Number(item.quantity) > 0)
    .map((item) => {
      const quantity = Number(item.quantity);
      const name = item.name?.trim() || "Entrada";
      const unitPrice =
        item.unitPrice !== undefined && item.unitPrice !== null
          ? parseReceiptMoney(item.unitPrice)
          : parseReceiptMoney(item.subtotal) / Math.max(quantity, 1);

      return `• ${quantity}x ${name} (${formatMoney(unitPrice)})`;
    });

  if (detailLines.length === 0) {
    detailLines.push("• Tu reserva");
  }

  const lines = [
    `¡Hola *${buyerName}*! 👋`,
    "",
    eventName
      ? `Tu reserva para *${eventName}* está confirmada. 🎟️`
      : "Tu reserva está confirmada. 🎟️",
    "",
    "*--- DETALLE DE TU RESERVA ---*",
    ...detailLines,
    "",
    "*--- RESUMEN ---*",
    `*Total de la reserva:* ${formatMoney(total)}`,
    `*Abonado hasta ahora:* ${formatMoney(amountPaid)}`,
    `⚠️ *Saldo pendiente:* ${formatMoney(pendingBalance)}`,
    "",
    "Deberás pagarlo en la puerta el día del evento.",
  ];

  if (input.orderCode?.trim()) {
    lines.push("", `*Mi código de orden es:* ${input.orderCode.trim()}`);
  }

  lines.push("", "_En un momento te envío el enlace seguro a tu reserva._");

  return lines.join("\n");
}

/**
 * Genera el "Recibo" premium de la compra. Es la MISMA función que usan
 * el envío automático de WhatsApp y los botones de respaldo manual, así
 * el texto copiado coincide carácter por carácter con el enviado.
 */
export function buildPurchaseReceipt(input: PurchaseReceiptInput): string {
  const buyerName = input.buyerName?.trim() || "cliente";
  const total = Math.max(parseReceiptMoney(input.total), 0);
  const amountPaid = Math.min(
    Math.max(parseReceiptMoney(input.amountPaid), 0),
    total
  );
  const pendingBalance = Math.max(total - amountPaid, 0);
  const paidPercent =
    total > 0
      ? Math.min(100, Math.round((amountPaid / total) * 100))
      : 100;
  const isPaidInFull = pendingBalance <= 0.009;

  const normalizedItems = input.items
    .filter((item) => Number(item.quantity) > 0)
    .map((item) => {
      const quantity = Number(item.quantity);
      const name =
        item.name?.trim() || (input.isFreeEntry ? "Consumo" : "Entrada");
      const unitPrice =
        item.unitPrice !== undefined && item.unitPrice !== null
          ? parseReceiptMoney(item.unitPrice)
          : parseReceiptMoney(item.subtotal) / Math.max(quantity, 1);

      return { quantity, name, unitPrice };
    });

  const itemLines = normalizedItems.map(
    (item) =>
      `• ${item.quantity}x ${item.name} (${formatMoney(item.unitPrice)})`
  );

  if (itemLines.length === 0) {
    itemLines.push("• Tu compra");
  }

  // ── RESERVA SIN PAGO ONLINE (pago 100% en puerta) ──────────
  // Mensaje premium: detalle de la reserva + resumen financiero claro.
  // El saldo se calcula SIEMPRE como total - amountPaid; en una reserva
  // pura amountPaid es 0, por lo que el saldo equivale al total.
  if (isReservationReceipt(input)) {
    return buildReservationReceipt({
      buyerName,
      eventTitle: input.eventTitle,
      items: input.items,
      total: input.total,
      amountPaid: input.amountPaid,
    });
  }

  const lines = [
    `¡Hola *${buyerName}*! 🎟️`,
    "",
    "Aquí está el resumen de tu compra.",
    "",
    "*--- DETALLE DE TU COMPRA ---*",
    ...itemLines,
    "",
    "*--- RESUMEN ---*",
    `*Total:* ${formatMoney(total)}`,
    `*Pagado:* ${formatMoney(amountPaid)} (${paidPercent}%)`,
    `*Saldo pendiente:* ${formatMoney(pendingBalance)}`,
  ];

  if (isPaidInFull) {
    lines.push(
      "",
      "¡Felicidades! Tu pago está completo. Disfruta tu evento 🎉"
    );
  }

  lines.push(
    "",
    isPaidInFull
      ? "_El enlace a tu ticket se envía en el siguiente mensaje._"
      : "_El enlace a tu reserva se envía en el siguiente mensaje._"
  );

  return lines.join("\n");
}

export function buildWhatsAppMessage(input: WhatsAppMessageInput): string {
  const isFreeEntry = input.accessModel === "FREE_ENTRY";
  const paymentType = input.paymentType ?? input.paymentPlan ?? "FULL";
  const buyerName = input.buyerName?.trim() || "cliente";

  // Reserva / pago en puerta: mismo mensaje premium con viñetas y
  // secciones que el envío automático y el botón "Copiar Mensaje".
  if (input.accessModel === "RESERVATION" || paymentType === "EVENT") {
    return buildReservationReceipt({
      buyerName,
      eventTitle: input.eventTitle,
      items: input.items,
      total: input.total,
      amountPaid: 0,
      orderCode: input.orderCode,
    });
  }

  const itemLines = input.items.map((item) => {
    // Kermés: nunca mostramos "General" ni nombres de zona internos.
    const itemName =
      isFreeEntry && /zona|general/i.test(item.name)
        ? "Voucher de Consumo"
        : item.name;

    return `• ${item.quantity}x ${itemName} (${formatMoney(item.unitPrice)} c/u)`;
  });

  const amountDue = input.amountDue ?? input.total;
  const balanceDue = Math.max(input.total - amountDue, 0);
  const isPartial = paymentType !== "FULL";

  const summaryLines = isPartial
    ? [
        `*Total:* ${formatMoney(input.total)}`,
        `*Pagando ahora${
          paymentType === "HALF" ? " (50%)" : " (personalizado)"
        }:* ${formatMoney(amountDue)}`,
        `*Saldo pendiente en puerta:* ${formatMoney(balanceDue)}`,
      ]
    : [`*Total a pagar:* ${formatMoney(amountDue)}`];

  return [
    `¡Hola *${buyerName}*! 👋`,
    "",
    `Tu pedido para *${input.eventTitle}* quedó registrado. 🎟️`,
    `📅 *Fecha:* ${formatEventDatePeru(input.eventDate)}`,
    `📧 *Email:* ${input.buyerEmail}`,
    ...(input.buyerDocument?.trim()
      ? [`🪪 *DNI:* ${input.buyerDocument.trim()}`]
      : []),
    ...(isFreeEntry ? ["🎟️ *Acceso:* Voucher de Consumo"] : []),
    "",
    "*--- DETALLE DE TU COMPRA ---*",
    ...itemLines,
    "",
    "*--- RESUMEN ---*",
    ...summaryLines,
    "",
    `*Mi código de orden es:* ${input.orderCode}`,
    "",
    "¡Gracias por tu compra!",
  ].join("\n");
}

// ============================================================
// CLIENTE DEL MICROSERVICIO DE WHATSAPP (whatsapp-bot/)
//
// El bot corre aparte (por defecto http://localhost:3001) y usa
// Baileys, así que no hay coste por API. Este módulo SOLO debe
// usarse en el servidor (acciones/server components).
//
// REGLA DE ORO (fallback de producción):
// WhatsApp es un canal "best effort". Si el microservicio está
// apagado, no es alcanzable desde Vercel o WhatsApp bloquea el
// envío (política anti-spam para números que nunca escribieron
// al bot), el error SOLO se registra en la consola del servidor.
// La venta, el correo con los tickets y la generación de códigos
// continúan normalmente.
//
// sendWhatsAppNotification NO lanza excepciones nunca:
// devuelve { success: false, error } y lo registra en consola.
// ============================================================

export interface WhatsAppSendResult {
  success: boolean;
  skipped?: boolean;
  messageId?: string | null;
  error?: string;
}

const DEFAULT_BOT_URL = "http://localhost:3001";
// Render Free puede tardar ~50 s en despertar tras inactividad. 60 s da
// margen para el cold start sin colgar la confirmación indefinidamente.
const DEFAULT_WHATSAPP_TIMEOUT_MS = 60_000;
const MAX_WHATSAPP_MESSAGE_LENGTH = 4096;

function getWhatsAppBotUrl(): string {
  return (process.env.WHATSAPP_BOT_URL?.trim() || DEFAULT_BOT_URL).replace(
    /\/+$/,
    ""
  );
}

function getWhatsAppTimeoutMs(): number {
  const parsed = Number(process.env.WHATSAPP_BOT_TIMEOUT_MS);
  return Number.isFinite(parsed) && parsed > 0
    ? parsed
    : DEFAULT_WHATSAPP_TIMEOUT_MS;
}

/**
 * true si la URL apunta a esta misma máquina (localhost/loopback).
 * En Vercel "localhost" es el propio contenedor serverless, no la PC
 * del negocio, así que el fetch siempre falla con "fetch failed".
 */
function isLoopbackUrl(rawUrl: string): boolean {
  try {
    const host = new URL(rawUrl).hostname.toLowerCase();
    return (
      host === "localhost" ||
      host === "127.0.0.1" ||
      host === "::1" ||
      host === "0.0.0.0" ||
      host.endsWith(".localhost")
    );
  } catch {
    return false;
  }
}

function isServerlessRuntime(): boolean {
  return Boolean(process.env.VERCEL);
}

/**
 * Envía un mensaje de texto por WhatsApp a través del microservicio.
 *
 * @param phone   Teléfono del destinatario (ej. "987654321" o "+51987654321").
 * @param message Texto a enviar (el bot agrega el código de país si falta).
 */
export interface WhatsAppSendOptions {
  /**
   * true (por defecto): el bot humaniza y divide el mensaje en
   * contexto + enlace. false: envía el texto tal cual, sin volver a
   * dividirlo. Se usa cuando la app ya envió el recibo y el enlace en
   * dos llamadas separadas.
   */
  split?: boolean;
  /**
   * URL pública del PNG del QR. Si se indica, el bot envía una imagen
   * con el texto como pie (caption) en lugar de un mensaje de solo texto.
   */
  imageUrl?: string;
}

export async function sendWhatsAppNotification(
  phone: string | null | undefined,
  message: string,
  options?: WhatsAppSendOptions
): Promise<WhatsAppSendResult> {
  try {
    // Se envía exactamente el teléfono del comprador de la orden,
    // normalizado a dígitos con código de país cuando corresponde.
    const cleanPhone = normalizePhoneNumber(phone);

    if (!cleanPhone) {
      return {
        success: false,
        skipped: true,
        error: "La orden no tiene teléfono de contacto.",
      };
    }

    if (!message?.trim()) {
      return { success: false, skipped: true, error: "Mensaje vacío." };
    }

    if (process.env.WHATSAPP_ENABLED === "false") {
      console.log(
        "[whatsapp] Envío deshabilitado por WHATSAPP_ENABLED=false. Mensaje omitido."
      );
      return { success: false, skipped: true };
    }

    if (message.length > MAX_WHATSAPP_MESSAGE_LENGTH) {
      return {
        success: false,
        error: `El mensaje supera el límite de ${MAX_WHATSAPP_MESSAGE_LENGTH} caracteres.`,
      };
    }

    const botUrl = getWhatsAppBotUrl();
    const url = `${botUrl}/send-ticket`;
    const token = process.env.WHATSAPP_BOT_TOKEN?.trim();
    const timeoutMs = getWhatsAppTimeoutMs();

    // Diagnóstico de producción: en Vercel "localhost" es el propio
    // contenedor serverless, nunca la PC del negocio.
    if (isServerlessRuntime() && isLoopbackUrl(botUrl)) {
      console.warn(
        `[whatsapp] WHATSAPP_BOT_URL="${botUrl}" no es alcanzable desde Vercel. ` +
          "En producción el bot debe correr en un VPS con IP pública o dominio propio " +
          "y WHATSAPP_BOT_URL debe apuntar allí."
      );
    }

    try {
      const response = await fetch(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { "x-bot-token": token } : {}),
        },
        body: JSON.stringify({
          phone: cleanPhone,
          message,
          ...(options?.split === false ? { split: false } : {}),
          ...(options?.imageUrl ? { imageUrl: options.imageUrl } : {}),
        }),
        signal: AbortSignal.timeout(timeoutMs),
        cache: "no-store",
      });

      const data = (await response.json().catch(() => ({}))) as {
        success?: boolean;
        messageId?: string | null;
        error?: string;
      };

      if (!response.ok || data.success === false) {
        const error = data.error || `HTTP ${response.status}`;
        console.error(
          `[whatsapp] No se pudo enviar el mensaje (${url}): ${error}. ` +
            "Causas típicas: bot desconectado, número sin WhatsApp o bloqueo anti-spam " +
            "(WhatsApp solo entrega a números que ya interactuaron con el bot). " +
            "El correo con los tickets NO se ve afectado; la venta continúa."
        );
        return { success: false, error };
      }

      console.log(
        `[whatsapp] Mensaje enviado a ${cleanPhone}${
          data.messageId ? ` (id: ${data.messageId})` : ""
        }.`
      );

      return { success: true, messageId: data.messageId ?? null };
    } catch (error: unknown) {
      const isTimeout =
        error instanceof Error &&
        (error.name === "TimeoutError" || error.name === "AbortError");

      if (isTimeout) {
        // Render Free puede tardar ~50 s en despertar. Se descarta el envío
        // (queda en whatsappError) pero la venta y el correo siguen.
        const reason = `Timeout tras ${timeoutMs} ms esperando al bot de WhatsApp.`;
        console.error(
          `[whatsapp] ${reason} El servicio gratuito de Render puede tardar ~50 s ` +
            "en despertar; el mensaje se omite. " +
            "El correo con los tickets NO se ve afectado; la venta continúa."
        );
        return { success: false, error: reason };
      }

      const reason =
        error instanceof Error ? error.message : String(error ?? "desconocido");

      const hint =
        isServerlessRuntime() && isLoopbackUrl(botUrl)
          ? "En Vercel el bot no puede ser localhost: usa la IP pública/dominio del VPS."
          : "Verifica que whatsapp-bot esté encendido (node index.js) y accesible desde el servidor.";

      console.error(
        `[whatsapp] Microservicio no disponible en ${url}. ${hint} ` +
          `Detalle: ${reason}. El correo con los tickets NO se ve afectado; la venta continúa.`
      );

      return { success: false, error: reason };
    }
  } catch (error: unknown) {
    // Red de seguridad: ningún fallo de WhatsApp debe romper la confirmación.
    const reason =
      error instanceof Error ? error.message : String(error ?? "desconocido");

    console.error(
      `[whatsapp] Error inesperado al notificar por WhatsApp: ${reason}. ` +
        "El correo con los tickets NO se ve afectado; la venta continúa."
    );

    return { success: false, error: reason };
  }
}

/** Consulta el estado del bot. Útil para diagnósticos; nunca lanza. */
export async function getWhatsAppHealth(): Promise<{
  ok: boolean;
  status?: string;
  error?: string;
}> {
  try {
    const response = await fetch(`${getWhatsAppBotUrl()}/health`, {
      signal: AbortSignal.timeout(3000),
      cache: "no-store",
    });

    if (!response.ok) {
      return { ok: false, status: `HTTP ${response.status}` };
    }

    const data = (await response.json()) as {
      ok?: boolean;
      status?: string;
    };

    return { ok: data.ok === true, status: data.status };
  } catch (error: unknown) {
    return {
      ok: false,
      error:
        error instanceof Error ? error.message : String(error ?? "desconocido"),
    };
  }
}
