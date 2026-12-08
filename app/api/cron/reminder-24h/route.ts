// app/api/cron/reminder-24h/route.ts
// ============================================================
// CRON JOB — RECORDATORIO 24 HORAS ANTES DEL EVENTO
// Programado para ejecutarse cada hora
// ============================================================

import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import nodemailer from "nodemailer";
import { buildTicketUrl } from "@/lib/access-tokens";
import { getPublicAppUrl } from "@/lib/app-url";
import { getGmailConfig } from "@/lib/env";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const authHeader = req.headers.get("authorization");
  if (!process.env.CRON_SECRET || authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const now = new Date();
    // Ventana: eventos que inician entre 23h y 25h a partir de este momento
    const in23Hours = new Date(now.getTime() + 23 * 60 * 60 * 1000);
    const in25Hours = new Date(now.getTime() + 25 * 60 * 60 * 1000);

    const upcomingEvents = await prisma.event.findMany({
      where: {
        startsAt: {
          gte: in23Hours,
          lte: in25Hours,
        },
        status: { in: ["PUBLISHED", "SOLD_OUT"] },
      },
      include: {
        venue: true,
        orders: {
          where: { status: "PAID" },
          include: {
            tickets: { include: { zone: true } },
          },
        },
      },
    });

    if (upcomingEvents.length === 0) {
      return NextResponse.json({
        message: "No hay eventos en la ventana de 24 horas próximas.",
        processed: 0,
      });
    }

    const { user: gmailUser, pass: gmailPass } = getGmailConfig();

    const transporter = nodemailer.createTransport({
      service: "gmail",
      auth: {
        user: gmailUser,
        pass: gmailPass,
      },
    });

    const appUrl = getPublicAppUrl();
    let sentCount = 0;

    for (const event of upcomingEvents) {
      for (const order of event.orders) {
        // Idempotencia: Verificar si ya se envió el recordatorio de 24h para esta orden
        const alreadySent = await prisma.emailLog.findFirst({
          where: {
            orderId: order.id,
            template: "event-reminder-24h",
            status: "SENT",
          },
        });

        if (alreadySent) continue;

        const emailLog = await prisma.emailLog.create({
          data: {
            to: order.buyerEmail,
            subject: `¡Mañana es el gran día! Recordatorio para ${event.title}`,
            template: "event-reminder-24h",
            status: "PENDING",
            orderId: order.id,
          },
        });

        try {
          const ticketsList = order.tickets
            .map(
              (t) => `
              <div style="background:#111E2A;padding:12px;border-radius:8px;margin-bottom:8px;border:1px solid #C5A059;">
                <p style="margin:0;color:#fff;font-weight:bold;">${
                  event.accessModel === "FREE_ENTRY"
                    ? "Voucher de Consumo"
                    : `Zona: ${t.zone.name}`
                }</p>
                <p style="margin:4px 0 0;color:#94a3b8;font-size:12px;">Código: ${t.code}</p>
                <a href="${appUrl}${buildTicketUrl(t.code)}" style="color:#C5A059;text-decoration:underline;font-size:12px;display:inline-block;margin-top:6px;">Ver QR de Entrada →</a>
              </div>
            `
            )
            .join("");

          const html = `
            <div style="background-color:#0A1F2E;padding:30px;font-family:Arial,sans-serif;color:#ffffff;">
              <div style="max-width:550px;margin:0 auto;background-color:#0D2538;border-radius:16px;border:1px solid rgba(255,255,255,0.1);padding:30px;">
                <div style="text-align:center;margin-bottom:20px;">
                  <span style="background-color:#C5A059;color:#0A1F2E;padding:4px 12px;border-radius:20px;font-size:11px;font-weight:bold;text-transform:uppercase;">¡Mañana nos vemos!</span>
                </div>
                <h1 style="color:#ffffff;font-size:22px;margin:0 0 10px;text-align:center;">
                  ${event.title}
                </h1>
                <p style="color:#cbd5e1;font-size:14px;line-height:1.6;text-align:center;">
                  Hola <strong>${order.buyerName}</strong>, falta solo 1 día para tu evento en <strong>${event.venue?.name || "GHL Lago Titicaca"}</strong>.
                </p>

                <div style="background-color:#0A1F2E;padding:16px;border-radius:12px;margin:20px 0;border:1px solid rgba(255,255,255,0.05);">
                  <p style="margin:0 0 8px;font-size:13px;color:#94a3b8;">📅 <strong>Fecha:</strong> ${new Date(event.startsAt).toLocaleDateString("es-PE", { timeZone: "America/Lima", weekday: "long", day: "numeric", month: "long" })}</p>
                  <p style="margin:0 0 8px;font-size:13px;color:#94a3b8;">⏰ <strong>Apertura de Puertas:</strong> ${event.doorsOpen || "Ver detalles en tu ticket"}</p>
                  <p style="margin:0;font-size:13px;color:#94a3b8;">📍 <strong>Ubicación:</strong> ${event.locationDetails || event.venue?.name || "Hotel GHL Lago Titicaca"}</p>
                </div>

                <h3 style="color:#C5A059;font-size:14px;text-transform:uppercase;margin:20px 0 10px;">Tus Entradas Digitales:</h3>
                ${ticketsList}

                <div style="text-align:center;margin-top:25px;padding-top:20px;border-top:1px solid rgba(255,255,255,0.1);">
                  <p style="color:#64748b;font-size:11px;margin:0;">
                    Recuerda llevar tu teléfono con suficiente batería y presentar el QR en puerta.
                  </p>
                </div>
              </div>
            </div>
          `;

          await transporter.sendMail({
            from: `"GHL Lago Titicaca" <${gmailUser}>`,
            to: order.buyerEmail,
            subject: `¡Mañana es el gran día! Recordatorio para ${event.title}`,
            html,
          });

          await prisma.emailLog.update({
            where: { id: emailLog.id },
            data: { status: "SENT", sentAt: new Date() },
          });

          sentCount++;
        } catch (err: any) {
          console.error(`[reminder-24h] Error con orden ${order.code}:`, err.message);
          await prisma.emailLog.update({
            where: { id: emailLog.id },
            data: { status: "FAILED", error: err.message },
          });
        }
      }
    }

    return NextResponse.json({
      success: true,
      remindersSent: sentCount,
      eventsChecked: upcomingEvents.length,
    });
  } catch (error: any) {
    console.error("[cron/reminder-24h] Error crítico:", error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
