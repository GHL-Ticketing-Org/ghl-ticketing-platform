// app/actions/email.ts
// ============================================================
// ENVÍO DE CORREO CON TICKETS — GHL LAGO TITICACA
//
// DISEÑO V2 — PALETA CORPORATIVA GHL:
//   Fondo general:   #F4F6F8 (Gris Horizonte)
//   Tarjeta central: #FFFFFF
//   Encabezado:      #0F4C81 (Azul Titicaca)
//   Texto principal: #0A1F2E (Azul Oscuro)
//   Botones CTA:     #0F4C81 con texto blanco
//   Detalles/líneas: #C5A059 (Dorado)
//   Sin emojis. Sin colores genéricos de IA.
//
// LÓGICA DINÁMICA POR accessModel:
//   TICKETED    → "Tus entradas para [Evento]" / QRs de acceso
//   FREE_ENTRY  → "Tu Voucher de Consumo para [Evento]" / QR en estaciones
//   RESERVATION → "Reserva Confirmada para [Evento]" / QR en entrada
//
// ARQUITECTURA:
// 1. Transporter SINGLETON con pool:true para reutilizar sockets SMTP.
// 2. force=true: ignora el Idempotency Guard (usado al confirmar pago).
// 3. Registro completo en EmailLog (PENDING → SENT con sentAt / FAILED).
// ============================================================

import nodemailer from "nodemailer";
import crypto from "crypto";
import { prisma } from "@/lib/prisma";
import { getGmailConfig } from "@/lib/env";
import { buildTicketUrl, buildOrderUrl, buildTicketQrUrl } from "@/lib/access-tokens";
import { getPublicAppUrl } from "@/lib/app-url";
import { getPaymentSummary } from "@/lib/payment-summary";
import {
  formatPeruDateLong,
  formatPeruTime,
  getLimaDate,
} from "@/lib/dates";
import {
  buildEmailReceiptText,
  getEmailReceiptSummary,
  formatEmailMoney,
  type EmailReceiptSummary,
} from "@/lib/email";

// =====================================================
// SINGLETON GLOBAL: Transporter persistente en globalThis
// Evita conexiones zombies y reutiliza sockets SMTP en Vercel
// =====================================================
const globalForNodemailer = globalThis as unknown as {
  nodemailerTransporter: nodemailer.Transporter | undefined;
};

function getTransporter(): nodemailer.Transporter {
  if (globalForNodemailer.nodemailerTransporter) {
    return globalForNodemailer.nodemailerTransporter;
  }

  // EnvError con detalle si falta GMAIL_USER / GMAIL_APP_PASSWORD.
  const { user, pass } = getGmailConfig();

  const transporter = nodemailer.createTransport({
    service: "gmail",
    pool: true,              // ✅ Reutiliza conexiones SMTP abiertas
    maxConnections: 3,       // Limita sockets concurrentes
    maxMessages: 100,        // Renueva socket tras 100 envíos
    rateDelta: 1000,         // Ventana de control de velocidad (ms)
    rateLimit: 5,            // Máximo 5 emails por segundo
    auth: {
      user,
      pass,
    },
    socketTimeout: 8000,     // 8s timeout de inactividad de socket (Vercel max 10s)
    connectionTimeout: 5000, // 5s timeout para handshake TCP inicial
    greetingTimeout: 5000,   // 5s timeout para saludo SMTP inicial
  });

  globalForNodemailer.nodemailerTransporter = transporter;
  return transporter;
}

/**
 * Envío genérico usando el MISMO transporter singleton de los tickets.
 * Se usa para correos transaccionales del panel (p. ej. OTP del admin).
 * Lanza error si las credenciales SMTP no están configuradas.
 */
export async function sendSystemMail(params: {
  to: string;
  subject: string;
  html: string;
  text?: string;
  /** Dirección a la que responderá el destinatario (p. ej. el visitante). */
  replyTo?: string;
}): Promise<void> {
  const user = process.env.GMAIL_USER?.trim();
  const pass = process.env.GMAIL_APP_PASSWORD?.trim();

  if (!user || !pass) {
    throw new Error(
      "El correo no está configurado (GMAIL_USER / GMAIL_APP_PASSWORD)."
    );
  }

  const transporter = getTransporter();

  await transporter.sendMail({
    from: `"GHL Lago Titicaca" <${user}>`,
    to: params.to,
    replyTo: params.replyTo,
    subject: params.subject,
    html: params.html,
    text: params.text,
  });
}

// =====================================================
// TEXTOS DINÁMICOS POR TIPO DE ACCESO
// =====================================================
type AccessModel = "TICKETED" | "FREE_ENTRY" | "RESERVATION";

function getEmailCopy(
  accessModel: AccessModel,
  eventTitle: string,
  buyerName: string,
  isReservation = false
) {
  // Reserva sin pago online ("reservar y pagar en el evento").
  // No hablamos de pago validado: el cliente todavía no ha pagado.
  if (isReservation) {
    return {
      subject: `Reserva Confirmada — ${eventTitle}`,
      greeting: `Hola, ${buyerName}.`,
      headline: "Tu reserva esta confirmada.",
      body: `Tu lugar esta asegurado. El saldo pendiente se cancela en la puerta el dia del evento. En el boton de abajo tienes el enlace seguro a tu reserva, donde podras presentar tu codigo de orden.`,
      ticketLabel: "Pase de Reserva",
      ctaLabel: "Ver mi reserva",
      footerNote:
        "Presenta el codigo de tu reserva al personal en la entrada. El pago se realiza en la puerta.",
    };
  }

  switch (accessModel) {
    case "FREE_ENTRY":
      return {
        subject: `Voucher de Consumo confirmado — ${eventTitle}`,
        greeting: `Hola, ${buyerName}.`,
        headline: "Tu Voucher de Consumo esta listo.",
        body: `Tu pago ha sido validado por nuestro equipo. A continuacion encontraras tu codigo QR de consumo para el evento. Presentalo en las estaciones de atencion para recibir tus productos.`,
        ticketLabel: "Voucher de Consumo",
        ctaLabel: "Ver mi Voucher QR",
        footerNote: "Presenta este codigo QR al personal del evento desde tu celular o impreso.",
      };
    case "RESERVATION":
      return {
        subject: `Reserva Confirmada — ${eventTitle}`,
        greeting: `Hola, ${buyerName}.`,
        headline: "Tu reserva ha sido confirmada.",
        body: `Tu pago ha sido validado y tu lugar esta asegurado. A continuacion encontraras tu codigo QR de acceso. Presentalo en la puerta del evento.`,
        ticketLabel: "Pase de Reserva",
        ctaLabel: "Ver mi QR de Acceso",
        footerNote: "Presenta este codigo QR en la entrada del evento desde tu celular o impreso.",
      };
    case "TICKETED":
    default:
      return {
        subject: `Tus entradas para ${eventTitle} — Pago Confirmado`,
        greeting: `Hola, ${buyerName}.`,
        headline: "Tus entradas ya estan listas.",
        body: `Tu pago ha sido validado y confirmado por nuestro equipo. A continuacion encontraras tus entradas digitales con codigo QR de acceso. Presenta cada QR en la puerta del evento.`,
        ticketLabel: "Entrada",
        ctaLabel: "Ver mi Entrada QR",
        footerNote: "Presenta cada codigo QR en la puerta del evento desde tu celular o impreso.",
      };
  }
}

// =====================================================
// PLANTILLA HTML — DISEÑO PREMIUM GHL
// =====================================================
function buildEmailHtml(params: {
  copy: ReturnType<typeof getEmailCopy>;
  buyerName: string;
  eventTitle: string;
  /** Fecha y hora del evento (se muestra en hora de Lima). */
  eventDate?: Date | string | null;
  orderCode: string;
  appUrl: string;
  accessModel: AccessModel;
  tickets: Array<{ code: string; ownerName: string; zoneName: string }>;
  accountCta: { label: string; url: string };
  summary: EmailReceiptSummary;
  /** true para reservas sin pago online (pago 100% en puerta). */
  isReservation?: boolean;
  /** Botón "Ver mi reserva" (solo reservas sin pago online). */
  reservationCta?: { label: string; url: string } | null;
}) {
  const { copy, buyerName, eventTitle, eventDate, orderCode, appUrl, accessModel, tickets, accountCta, summary, isReservation = false, reservationCta } = params;
  const isFreeEntry = accessModel === "FREE_ENTRY";
  const summaryLabel = isReservation
    ? "Detalle de tu reserva"
    : "Resumen de tu compra";
  const totalLabel = isReservation ? "Total de la reserva" : "Total";
  const paidLabel = isReservation
    ? "Abonado hasta ahora"
    : `Pagado (${summary.paidPercent}%)`;
  const hasPendingBalance = summary.pendingBalance > 0.009;

  const summaryItemRows =
    summary.items.length > 0
      ? summary.items
          .map(
            (item) => `
                <tr>
                  <td style="padding: 7px 0; font-size: 14px; color: #3D5166;">${item.quantity}x ${item.label}</td>
                  <td align="right" style="padding: 7px 0; font-size: 14px; color: #0A1F2E; font-weight: 700; white-space: nowrap;">${formatEmailMoney(item.unitPrice)}</td>
                </tr>`
          )
          .join("")
      : `<tr><td style="padding: 7px 0; font-size: 14px; color: #3D5166;">Tu compra</td><td></td></tr>`;

  const summaryBlock = `
              <!-- RESUMEN DE COMPRA / RESERVA (RECIBO) -->
              <div style="background-color: #FFFFFF; border: 1px solid #E8ECF0; border-radius: 8px; padding: 18px 20px; margin-bottom: 28px;">
                <p style="margin: 0 0 10px 0; font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.08em; color: #9AABB8;">${summaryLabel}</p>
                <table width="100%" cellpadding="0" cellspacing="0" role="presentation">
                  ${summaryItemRows}
                  <tr><td colspan="2" style="border-top: 1px solid #E8ECF0; padding-top: 10px;"></td></tr>
                  <tr>
                    <td style="font-size: 14px; font-weight: 700; color: #0A1F2E;">${totalLabel}</td>
                    <td align="right" style="font-size: 15px; font-weight: 800; color: #0A1F2E; white-space: nowrap;">${formatEmailMoney(summary.total)}</td>
                  </tr>
                  <tr>
                    <td style="padding-top: 4px; font-size: 13px; color: #6B7E8F;">${paidLabel}</td>
                    <td align="right" style="padding-top: 4px; font-size: 13px; font-weight: 700; color: #0F4C81; white-space: nowrap;">${formatEmailMoney(summary.amountPaid)}</td>
                  </tr>
                  ${hasPendingBalance
                    ? `<tr>
                    <td bgcolor="#FBF6EA" style="padding: 10px 12px; font-size: 13px; font-weight: 800; color: #8A6A1F; border-radius: 6px 0 0 6px;">⚠️ Saldo pendiente</td>
                    <td bgcolor="#FBF6EA" align="right" style="padding: 10px 12px; font-size: 15px; font-weight: 900; color: #8A6A1F; border-radius: 0 6px 6px 0; white-space: nowrap;">${formatEmailMoney(summary.pendingBalance)}</td>
                  </tr>`
                    : ""}
                </table>
                ${isReservation && hasPendingBalance
                  ? `<p style="margin: 12px 0 0 0; font-size: 12px; font-weight: 600; color: #8A6A1F;">Deberás pagarlo en la puerta el día del evento.</p>`
                  : ""}
                ${summary.isPaidInFull
                  ? `<p style="margin: 12px 0 0 0; font-size: 13px; font-weight: 700; color: #0F4C81;">¡Felicidades! Tu pago está completo. Disfruta tu evento.</p>`
                  : ""}
              </div>`;

  const ticketCards = tickets
    .map(
      (ticket, index) => `
    <div style="
      margin-bottom: 16px;
      border: 1px solid #E8ECF0;
      border-left: 4px solid #C5A059;
      border-radius: 8px;
      overflow: hidden;
      background: #FFFFFF;
    ">
      <div style="padding: 16px 20px; border-bottom: 1px solid #F4F6F8;">
        <p style="
          margin: 0 0 2px 0;
          font-size: 11px;
          font-weight: 700;
          text-transform: uppercase;
          letter-spacing: 0.08em;
          color: #C5A059;
        ">${copy.ticketLabel} ${index + 1}</p>
        <p style="
          margin: 0;
          font-size: 17px;
          font-weight: 700;
          color: #0A1F2E;
          line-height: 1.3;
        ">${ticket.ownerName}</p>
        <p style="
          margin: 4px 0 0 0;
          font-size: 13px;
          color: #6B7E8F;
        ">${isFreeEntry ? "Voucher de Consumo" : `Zona: ${ticket.zoneName}`}</p>
      </div>
      <div style="padding: 18px 20px 12px 20px; background: #FFFFFF; text-align: center;">
        <img
          src="${appUrl}${buildTicketQrUrl(ticket.code)}"
          alt="Código QR ${ticket.code}"
          width="200"
          height="200"
          style="display: block; margin: 0 auto; width: 200px; height: 200px; border: 0;"
        />
        <p style="margin: 8px 0 0 0; font-size: 11px; color: #9AABB8;">
          Presenta este QR desde tu celular o impreso.
        </p>
      </div>
      <div style="padding: 0 20px 16px 20px; background: #FFFFFF;">
        <a
          href="${appUrl}${buildTicketUrl(ticket.code)}"
          style="
            display: block;
            text-align: center;
            background-color: #0F4C81;
            color: #FFFFFF;
            text-decoration: none;
            font-size: 14px;
            font-weight: 700;
            letter-spacing: 0.04em;
            padding: 13px 24px;
            border-radius: 6px;
            text-transform: uppercase;
          "
        >${copy.ctaLabel}</a>
      </div>
    </div>`
    )
    .join("");

  return `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${copy.subject}</title>
</head>
<body style="
  margin: 0;
  padding: 0;
  background-color: #F4F6F8;
  font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Helvetica, Arial, sans-serif;
  -webkit-font-smoothing: antialiased;
">
  <!-- WRAPPER -->
  <table width="100%" cellpadding="0" cellspacing="0" role="presentation" style="background-color: #F4F6F8; padding: 40px 16px;">
    <tr>
      <td align="center">

        <!-- TARJETA CENTRAL -->
        <table width="100%" cellpadding="0" cellspacing="0" role="presentation" style="
          max-width: 580px;
          background-color: #FFFFFF;
          border-radius: 12px;
          overflow: hidden;
          box-shadow: 0 4px 24px rgba(10, 31, 46, 0.10);
        ">

          <!-- ENCABEZADO MARCA -->
          <tr>
            <td style="
              background-color: #0F4C81;
              padding: 32px 40px;
              text-align: center;
            ">
              <p style="
                margin: 0 0 4px 0;
                font-size: 26px;
                font-weight: 900;
                letter-spacing: 0.15em;
                color: #FFFFFF;
                text-transform: uppercase;
              ">GHL LAGO TITICACA</p>
              <p style="
                margin: 0;
                font-size: 11px;
                font-weight: 600;
                letter-spacing: 0.25em;
                color: #C5A059;
                text-transform: uppercase;
              ">Ticketing Oficial</p>
            </td>
          </tr>

          <!-- CUERPO PRINCIPAL -->
          <tr>
            <td style="padding: 40px 40px 32px 40px;">

              <!-- SALUDO Y TITULAR -->
              <p style="
                margin: 0 0 6px 0;
                font-size: 14px;
                color: #6B7E8F;
              ">${copy.greeting}</p>
              <h1 style="
                margin: 0 0 16px 0;
                font-size: 24px;
                font-weight: 800;
                color: #0A1F2E;
                line-height: 1.25;
              ">${copy.headline}</h1>

              <!-- LÍNEA DORADA DECORATIVA -->
              <div style="
                width: 48px;
                height: 3px;
                background-color: #C5A059;
                border-radius: 2px;
                margin-bottom: 20px;
              "></div>

              <!-- CUERPO DEL MENSAJE -->
              <p style="
                margin: 0 0 32px 0;
                font-size: 15px;
                line-height: 1.65;
                color: #3D5166;
              ">${copy.body}</p>

              <!-- SEPARADOR EVENTO -->
              <div style="
                background-color: #F4F6F8;
                border: 1px solid #E8ECF0;
                border-radius: 8px;
                padding: 14px 20px;
                margin-bottom: 28px;
              ">
                <p style="
                  margin: 0;
                  font-size: 11px;
                  font-weight: 700;
                  text-transform: uppercase;
                  letter-spacing: 0.08em;
                  color: #9AABB8;
                  margin-bottom: 4px;
                ">Evento</p>
                <p style="
                  margin: 0;
                  font-size: 17px;
                  font-weight: 700;
                  color: #0F4C81;
                ">${eventTitle}</p>
                ${
                  eventDate
                    ? `<p style="margin: 6px 0 0 0; font-size: 13px; color: #6B7E8F;">
                  ${formatPeruDateLong(eventDate)} · ${formatPeruTime(eventDate)}
                </p>`
                    : ""
                }
              </div>

              ${summaryBlock}

              ${reservationCta
                ? `<div style="text-align: center; margin: 0 0 28px 0;">
                <a href="${reservationCta.url}" style="display:inline-block;background-color:#C5A059;color:#0A1F2E;font-size:14px;font-weight:800;padding:15px 28px;border-radius:8px;text-decoration:none;text-transform:uppercase;letter-spacing:0.06em;">${reservationCta.label}</a>
              </div>`
                : ""}

              <!-- TARJETAS DE TICKETS/VOUCHERS -->
              ${ticketCards}

              <!-- CTA: CUENTA DEL CLIENTE -->
              <table cellpadding="0" cellspacing="0" width="100%" style="margin-top: 8px;">
                <tr>
                  <td align="center" style="background-color: #F4F6FA; border: 1px solid #E2ECF0; border-radius: 10px; padding: 20px;">
                    <p style="margin: 0 0 12px 0; font-size: 13px; color: #0B1938; font-weight: 700;">
                      Gestiona tus entradas, descarga tus QR y revisa tu historial.
                    </p>
                    <a href="${accountCta.url}" style="display: inline-block; background-color: #1D5BFF; color: #FFFFFF; font-size: 13px; font-weight: 800; padding: 14px 22px; border-radius: 8px; text-decoration: none; text-transform: uppercase; letter-spacing: 0.04em;">
                      ${accountCta.label}
                    </a>
                  </td>
                </tr>
              </table>

            </td>
          </tr>

          <!-- BLOQUE DE CÓDIGO DE ORDEN -->
          <tr>
            <td style="
              padding: 20px 40px;
              background-color: #F9FAFC;
              border-top: 1px solid #E8ECF0;
            ">
              <p style="
                margin: 0 0 4px 0;
                font-size: 11px;
                font-weight: 700;
                text-transform: uppercase;
                letter-spacing: 0.08em;
                color: #9AABB8;
              ">Codigo de orden</p>
              <p style="
                margin: 0;
                font-size: 14px;
                font-family: 'Courier New', Courier, monospace;
                font-weight: 700;
                color: #0A1F2E;
                letter-spacing: 0.05em;
              ">${orderCode}</p>
            </td>
          </tr>

          <!-- NOTA DE USO -->
          <tr>
            <td style="
              padding: 20px 40px;
              border-top: 1px solid #E8ECF0;
            ">
              <p style="
                margin: 0;
                font-size: 13px;
                line-height: 1.6;
                color: #9AABB8;
                text-align: center;
              ">${copy.footerNote}</p>
            </td>
          </tr>

          <!-- PIE DE MARCA -->
          <tr>
            <td style="
              background-color: #0A1F2E;
              padding: 24px 40px;
              text-align: center;
            ">
              <p style="
                margin: 0 0 6px 0;
                font-size: 13px;
                font-weight: 700;
                letter-spacing: 0.12em;
                color: #FFFFFF;
                text-transform: uppercase;
              ">GHL Lago Titicaca</p>
              <p style="
                margin: 0;
                font-size: 11px;
                color: #4A6477;
              ">Este correo es una confirmacion automatica. Por favor no respondas a este mensaje.</p>
            </td>
          </tr>

        </table>
        <!-- FIN TARJETA CENTRAL -->

      </td>
    </tr>
  </table>
</body>
</html>`;
}

// =====================================================
// FUNCION PRINCIPAL DE ENVÍO
// =====================================================
export async function sendTicketsEmail(orderId: string, force: boolean = false) {
  const isE2E = process.env.E2E_TEST === "1";

  // 1. Validación preventiva de credenciales (omitida en E2E)
  const gmailUser = process.env.GMAIL_USER?.trim();
  const gmailPass = process.env.GMAIL_APP_PASSWORD?.trim();

  if (!isE2E && (!gmailUser || !gmailPass)) {
    const errorMsg = "Credenciales SMTP (GMAIL_USER / GMAIL_APP_PASSWORD) no configuradas en el entorno.";
    console.error(`[email] Error critico: ${errorMsg}`);
    return { success: false, error: errorMsg };
  }

  // 2. Cargar la orden con tickets, zonas, items y evento
  const order = await prisma.order.findUnique({
    where: { id: orderId },
    include: {
      event: true,
      items: {
        include: {
          zone: true,
          product: { include: { catalogItem: true } },
        },
      },
      tickets: { include: { zone: true } },
    },
  });

  if (!order) {
    return { success: false, error: `Orden ${orderId} no encontrada en base de datos.` };
  }

  // 3. Contexto de acceso. Una reserva sin pago online NO emite tickets,
  // pero sí debe recibir su correo de "Reserva Confirmada" con el enlace
  // a la orden. El resto de órdenes sin tickets mantiene el skip legado.
  const accessModel = (order.event.accessModel as AccessModel) ?? "TICKETED";
  const paymentType = order.paymentType ?? order.paymentPlan ?? "FULL";
  const isReservation =
    accessModel === "RESERVATION" || paymentType === "EVENT";

  if (order.tickets.length === 0 && !isReservation) {
    console.log(`[email] Orden ${order.code} sin tickets para QR (comanda/consumo legacy). Skipping.`);
    return { success: true, skipped: true, isConsumptionOnly: true };
  }

  const buyerEmail = order.buyerEmail?.trim();
  if (!buyerEmail || !buyerEmail.includes("@")) {
    return { success: false, error: `El correo del comprador '${order.buyerEmail}' es invalido.` };
  }

  // E2E: registrar el envío sin abrir SMTP real.
  if (isE2E) {
    await prisma.emailLog.create({
      data: {
        to: buyerEmail,
        subject: `Confirmacion de pago — ${order.event.title}`,
        template: "tickets-link",
        status: "SENT",
        orderId: order.id,
        ticketId: order.tickets[0]?.id ?? null,
        sentAt: new Date(),
      },
    });
    console.log(
      `[email][E2E] EmailLog SENT simulado para ${buyerEmail} — orden ${order.code}`
    );
    return { success: true };
  }

  // 4. Idempotency Guard (omitido si force = true)
  if (!force) {
    const existingLog = await prisma.emailLog.findFirst({
      where: { orderId, template: "tickets-link", status: "SENT" },
    });
    if (existingLog) {
      console.log(`[email] Correo ya enviado (log ${existingLog.id}). Skipping.`);
      return { success: true, skipped: true };
    }
  } else {
    console.log(`[email] Envio forzado para orden ${order.code} a ${buyerEmail} (force=true).`);
  }

  // 5. Registrar EmailLog en PENDING
  const emailLog = await prisma.emailLog.create({
    data: {
      to: buyerEmail,
      subject: `Confirmacion de pago — ${order.event.title}`,
      template: "tickets-link",
      status: "PENDING",
      orderId: order.id,
      ticketId: order.tickets[0]?.id ?? null,
    },
  });

  try {
    const appUrl = getPublicAppUrl();
    const orderUrl = `${appUrl}${buildOrderUrl(order.code)}`;
    const copy = getEmailCopy(accessModel, order.event.title, order.buyerName, isReservation);
    // Botón "Ver mi reserva" para reservas sin pago online.
    const reservationCta = isReservation
      ? { label: "Ver mi reserva", url: orderUrl }
      : null;

    // CTA de cuenta: si el comprador aún no tiene contraseña, generamos un
    // enlace SET_PASSWORD para que active su cuenta y vea su historial.
    const accountUser = await prisma.user.findUnique({
      where: { email: buyerEmail },
      select: { id: true, passwordHash: true },
    });

    let accountCta = {
      label: "Gestiona tus tickets",
      url: `${appUrl}/mi-cuenta`,
    };

    if (accountUser && !accountUser.passwordHash) {
      let authToken = await prisma.authToken.findFirst({
        where: {
          userId: accountUser.id,
          type: "SET_PASSWORD",
          usedAt: null,
          expiresAt: { gt: new Date() },
        },
        orderBy: { createdAt: "desc" },
        select: { token: true },
      });

      if (!authToken) {
        const rawToken = crypto.randomBytes(32).toString("hex");
        await prisma.authToken.create({
          data: {
            token: rawToken,
            userId: accountUser.id,
            type: "SET_PASSWORD",
            expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
          },
        });
        authToken = { token: rawToken };
      }

      accountCta = {
        label: "Crea tu cuenta para gestionar tus tickets",
        url: `${appUrl}/establecer-contrasena?token=${authToken.token}`,
      };
    }

    // Ordenar tickets por nombre de zona para presentación limpia
    const sortedTickets = [...order.tickets]
      .sort((a, b) => a.zone.name.localeCompare(b.zone.name))
      .map((t) => ({
        code: t.code,
        ownerName: t.ownerName,
        zoneName: t.zone.name,
      }));

    // Recibo premium: mismo resumen que WhatsApp, adaptado al correo.
    const paymentSummary = getPaymentSummary(order);
    const receiptItems = order.items.map((item) => ({
      quantity: item.quantity,
      name:
        accessModel === "FREE_ENTRY"
          ? "Consumo"
          : item.zone?.name ?? item.product?.catalogItem?.name ?? "Entrada",
      unitPrice: item.unitPrice,
      subtotal: item.subtotal,
    }));
    const receiptSummary = getEmailReceiptSummary({
      buyerName: order.buyerName,
      isFreeEntry: accessModel === "FREE_ENTRY",
      items: receiptItems,
      total: paymentSummary.total,
      amountPaid: paymentSummary.amountPaid,
    });
    const receiptText = buildEmailReceiptText({
      buyerName: order.buyerName,
      isFreeEntry: accessModel === "FREE_ENTRY",
      items: receiptItems,
      total: paymentSummary.total,
      amountPaid: paymentSummary.amountPaid,
    });
    const ticketsText = sortedTickets
      .map(
        (ticket) =>
          `${ticket.code} | ${
            accessModel === "FREE_ENTRY" ? "Voucher de Consumo" : ticket.zoneName
          }: ${appUrl}${buildTicketUrl(ticket.code)}\nQR: ${appUrl}${buildTicketQrUrl(
            ticket.code
          )}`
      )
      .join("\n");
    const emailTextLines: string[] = [receiptText];

    if (isReservation && sortedTickets.length === 0) {
      emailTextLines.push(
        "",
        "Tu reserva está confirmada. El saldo pendiente se cancela en la puerta del evento.",
        `Código de orden: ${order.code}`,
        `Ver mi reserva: ${orderUrl}`
      );
    } else {
      emailTextLines.push(
        "Tus accesos:",
        ticketsText,
        "",
        `Código de orden: ${order.code}`
      );
      if (isReservation) {
        emailTextLines.push(`Ver mi reserva: ${orderUrl}`);
      }
      emailTextLines.push(`Gestiona tus tickets: ${accountCta.url}`);
    }

    const emailText = emailTextLines.join("\n");

    const html = buildEmailHtml({
      copy,
      buyerName: order.buyerName,
      eventTitle: order.event.title,
      eventDate: order.event.startsAt,
      orderCode: order.code,
      appUrl,
      accessModel,
      tickets: sortedTickets,
      accountCta,
      summary: receiptSummary,
      isReservation,
      reservationCta,
    });

    // 6. Enviar mediante el transporter Singleton
    const transporter = getTransporter();
    await transporter.sendMail({
      from: `"GHL Lago Titicaca" <${gmailUser}>`,
      to: buyerEmail,
      subject: copy.subject,
      html,
      text: emailText,
    });

    // 7. Actualizar EmailLog a SENT con sentAt exacto
    const sentAt = new Date();
    await prisma.emailLog.update({
      where: { id: emailLog.id },
      data: { status: "SENT", sentAt },
    });

    console.log(`[email] Correo entregado a ${buyerEmail} (${getLimaDate(sentAt)}) — Orden ${order.code}`);
    return { success: true };
  } catch (error: any) {
    // 8. Actualizar EmailLog a FAILED
    await prisma.emailLog
      .update({
        where: { id: emailLog.id },
        data: { status: "FAILED", error: error.message },
      })
      .catch(() => {
        console.error("[email] No se pudo actualizar EmailLog a FAILED");
      });

    console.error(`[email] Error en sendMail para ${buyerEmail}:`, error.message);
    return { success: false, error: error.message };
  }
}

// =====================================================
// CORREO DE RESERVA CON SALDO PENDIENTE (PLAN 50%)
// Se envía al confirmar el adelanto del 50%. NO incluye QRs:
// los tickets se generan recién al cobrar el saldo en puerta.
// =====================================================
function formatSoles(value: number): string {
  return `S/ ${Number(value).toFixed(2)}`;
}

function buildBalanceEmailHtml(params: {
  buyerName: string;
  eventTitle: string;
  orderCode: string;
  orderUrl: string;
  total: number;
  paid: number;
  balance: number;
}): string {
  const { buyerName, eventTitle, orderCode, orderUrl, total, paid, balance } = params;

  return `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Reserva confirmada — Falta saldo</title>
</head>
<body style="margin:0;padding:0;background-color:#F4F6F8;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,Arial,sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0" role="presentation" style="background-color:#F4F6F8;padding:40px 16px;">
    <tr>
      <td align="center">
        <table width="100%" cellpadding="0" cellspacing="0" role="presentation" style="max-width:580px;background-color:#FFFFFF;border-radius:12px;overflow:hidden;box-shadow:0 4px 24px rgba(10,31,46,0.10);">
          <tr>
            <td style="background-color:#0F4C81;padding:32px 40px;text-align:center;">
              <p style="margin:0 0 4px 0;font-size:26px;font-weight:900;letter-spacing:0.15em;color:#FFFFFF;text-transform:uppercase;">GHL LAGO TITICACA</p>
              <p style="margin:0;font-size:11px;font-weight:600;letter-spacing:0.25em;color:#C5A059;text-transform:uppercase;">Ticketing Oficial</p>
            </td>
          </tr>
          <tr>
            <td style="padding:40px 40px 24px 40px;">
              <p style="margin:0 0 6px 0;font-size:14px;color:#6B7E8F;">Hola, ${buyerName}.</p>
              <h1 style="margin:0 0 16px 0;font-size:24px;font-weight:800;color:#0A1F2E;line-height:1.25;">Reserva confirmada — Falta saldo</h1>
              <div style="width:48px;height:3px;background-color:#C5A059;border-radius:2px;margin-bottom:20px;"></div>
              <p style="margin:0 0 24px 0;font-size:15px;line-height:1.65;color:#3D5166;">
                Registramos tu adelanto del 50%. Tu lugar esta reservado para <strong>${eventTitle}</strong>.
                Aun queda un saldo pendiente que deberas pagar en la puerta del evento. Tus codigos QR
                se generaran y enviaran a tu correo y WhatsApp cuando se complete el pago.
              </p>

              <div style="background-color:#F4F6F8;border:1px solid #E8ECF0;border-radius:8px;padding:18px 20px;margin-bottom:24px;">
                <table width="100%" cellpadding="0" cellspacing="0" role="presentation">
                  <tr>
                    <td style="padding:4px 0;font-size:13px;color:#6B7E8F;">Total de la orden</td>
                    <td align="right" style="padding:4px 0;font-size:14px;font-weight:700;color:#0A1F2E;">${formatSoles(total)}</td>
                  </tr>
                  <tr>
                    <td style="padding:4px 0;font-size:13px;color:#6B7E8F;">Adelanto pagado (50%)</td>
                    <td align="right" style="padding:4px 0;font-size:14px;font-weight:700;color:#0F4C81;">${formatSoles(paid)}</td>
                  </tr>
                  <tr>
                    <td style="padding:10px 0 4px 0;border-top:1px solid #E8ECF0;font-size:13px;font-weight:700;color:#0A1F2E;">Saldo pendiente (50%)</td>
                    <td align="right" style="padding:10px 0 4px 0;border-top:1px solid #E8ECF0;font-size:18px;font-weight:900;color:#C5A059;">${formatSoles(balance)}</td>
                  </tr>
                </table>
              </div>

              <table cellpadding="0" cellspacing="0" width="100%" role="presentation">
                <tr>
                  <td align="center" style="background-color:#F4F6FA;border:1px solid #E2ECF0;border-radius:10px;padding:20px;">
                    <p style="margin:0 0 12px 0;font-size:13px;color:#0B1938;font-weight:700;">Revisa el detalle de tu reserva en cualquier momento.</p>
                    <a href="${orderUrl}" style="display:inline-block;background-color:#0F4C81;color:#FFFFFF;font-size:13px;font-weight:800;padding:14px 22px;border-radius:8px;text-decoration:none;text-transform:uppercase;letter-spacing:0.04em;">Ver mi reserva</a>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
          <tr>
            <td style="padding:20px 40px;background-color:#F9FAFC;border-top:1px solid #E8ECF0;">
              <p style="margin:0 0 4px 0;font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:0.08em;color:#9AABB8;">Codigo de orden</p>
              <p style="margin:0;font-size:14px;font-family:'Courier New',Courier,monospace;font-weight:700;color:#0A1F2E;letter-spacing:0.05em;">${orderCode}</p>
            </td>
          </tr>
          <tr>
            <td style="padding:20px 40px;border-top:1px solid #E8ECF0;">
              <p style="margin:0;font-size:13px;line-height:1.6;color:#9AABB8;text-align:center;">Presenta tu codigo de orden y tu documento en la puerta para cancelar el saldo. Los codigos QR se envian al correo y WhatsApp.</p>
            </td>
          </tr>
          <tr>
            <td style="background-color:#0A1F2E;padding:24px 40px;text-align:center;">
              <p style="margin:0 0 6px 0;font-size:13px;font-weight:700;letter-spacing:0.12em;color:#FFFFFF;text-transform:uppercase;">GHL Lago Titicaca</p>
              <p style="margin:0;font-size:11px;color:#4A6477;">Este correo es una confirmacion automatica. Por favor no respondas a este mensaje.</p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

export async function sendReservationBalanceEmail(orderId: string) {
  const isE2E = process.env.E2E_TEST === "1";
  const gmailUser = process.env.GMAIL_USER?.trim();
  const gmailPass = process.env.GMAIL_APP_PASSWORD?.trim();

  if (!isE2E && (!gmailUser || !gmailPass)) {
    const errorMsg =
      "Credenciales SMTP (GMAIL_USER / GMAIL_APP_PASSWORD) no configuradas en el entorno.";
    console.error(`[email] Error critico: ${errorMsg}`);
    return { success: false, error: errorMsg };
  }

  const order = await prisma.order.findUnique({
    where: { id: orderId },
    include: { event: true },
  });

  if (!order) {
    return { success: false, error: `Orden ${orderId} no encontrada en base de datos.` };
  }

  const buyerEmail = order.buyerEmail?.trim();
  if (!buyerEmail || !buyerEmail.includes("@")) {
    return { success: false, error: `El correo del comprador '${order.buyerEmail}' es invalido.` };
  }

  const total = Number(order.total);
  const paid = Number(order.amountPaid);
  const balance = Math.max(total - paid, 0);
  const subject = `Reserva confirmada — Falta saldo — ${order.event.title}`;

  if (isE2E) {
    await prisma.emailLog.create({
      data: {
        to: buyerEmail,
        subject,
        template: "reservation-balance",
        status: "SENT",
        orderId: order.id,
        sentAt: new Date(),
      },
    });
    console.log(
      `[email][E2E] EmailLog SENT simulado (reserva con saldo) para ${buyerEmail} — orden ${order.code}`
    );
    return { success: true, skipped: false, pendingBalance: balance };
  }

  const existingLog = await prisma.emailLog.findFirst({
    where: { orderId, template: "reservation-balance", status: "SENT" },
  });
  if (existingLog) {
    console.log(`[email] Correo de reserva ya enviado (log ${existingLog.id}). Skipping.`);
    return { success: true, skipped: true, pendingBalance: balance };
  }

  const emailLog = await prisma.emailLog.create({
    data: {
      to: buyerEmail,
      subject,
      template: "reservation-balance",
      status: "PENDING",
      orderId: order.id,
    },
  });

  try {
    const appUrl = getPublicAppUrl();
    const html = buildBalanceEmailHtml({
      buyerName: order.buyerName,
      eventTitle: order.event.title,
      orderCode: order.code,
      orderUrl: `${appUrl}${buildOrderUrl(order.code)}`,
      total,
      paid,
      balance,
    });

    const transporter = getTransporter();
    await transporter.sendMail({
      from: `"GHL Lago Titicaca" <${gmailUser}>`,
      to: buyerEmail,
      subject,
      html,
    });

    const sentAt = new Date();
    await prisma.emailLog.update({
      where: { id: emailLog.id },
      data: { status: "SENT", sentAt },
    });

    console.log(
      `[email] Correo de reserva con saldo entregado a ${buyerEmail} (${getLimaDate(sentAt)}) — Orden ${order.code}`
    );
    return { success: true, skipped: false, pendingBalance: balance };
  } catch (error: any) {
    await prisma.emailLog
      .update({
        where: { id: emailLog.id },
        data: { status: "FAILED", error: error.message },
      })
      .catch(() => {
        console.error("[email] No se pudo actualizar EmailLog a FAILED");
      });

    console.error(`[email] Error en sendMail (reserva con saldo) para ${buyerEmail}:`, error.message);
    return { success: false, error: error.message };
  }
}
