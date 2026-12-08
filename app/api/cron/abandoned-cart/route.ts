// app/api/cron/abandoned-cart/route.ts
// ============================================================
// CRON JOB — RECUPERACIÓN DE CARRITOS / ÓRDENES PENDIENTES (+2h)
// Programado para ejecutarse cada 30 minutos
// ============================================================

import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import nodemailer from "nodemailer";
import { formatPrice } from "@/lib/utils";
import { buildOrderUrl } from "@/lib/access-tokens";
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
    // Órdenes pendientes creadas hace más de 2 horas y menos de 24 horas (que no hayan expirado)
    const twoHoursAgo = new Date(now.getTime() - 2 * 60 * 60 * 1000);
    const twentyFourHoursAgo = new Date(now.getTime() - 24 * 60 * 60 * 1000);

    const pendingOrders = await prisma.order.findMany({
      where: {
        status: "PENDING",
        createdAt: {
          lte: twoHoursAgo,
          gte: twentyFourHoursAgo,
        },
        OR: [
          { expiresAt: null },
          { expiresAt: { gt: now } },
        ],
      },
      include: {
        event: true,
      },
    });

    if (pendingOrders.length === 0) {
      return NextResponse.json({
        message: "No hay órdenes pendientes para recordar.",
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

    for (const order of pendingOrders) {
      // Idempotencia: Verificar si ya se envió el correo de carrito abandonado
      const alreadySent = await prisma.emailLog.findFirst({
        where: {
          orderId: order.id,
          template: "abandoned-cart",
          status: "SENT",
        },
      });

      if (alreadySent) continue;

      const emailLog = await prisma.emailLog.create({
        data: {
          to: order.buyerEmail,
          subject: `¿Aún deseas tus entradas para ${order.event.title}? Tu reserva está esperando`,
          template: "abandoned-cart",
          status: "PENDING",
          orderId: order.id,
        },
      });

      try {
        const checkoutUrl = `${appUrl}${buildOrderUrl(order.code)}`;

        const html = `
          <div style="background-color:#0A1F2E;padding:30px;font-family:Arial,sans-serif;color:#ffffff;">
            <div style="max-width:550px;margin:0 auto;background-color:#111E2A;border-radius:16px;border:1px solid rgba(255,255,255,0.1);padding:30px;text-align:center;">
              <span style="background-color:#C5A059;color:#0A1F2E;padding:4px 12px;border-radius:20px;font-size:11px;font-weight:bold;text-transform:uppercase;">Reserva en Espera</span>
              
              <h1 style="color:#ffffff;font-size:22px;margin:16px 0 8px;">
                ¡Hola, ${order.buyerName}! Notamos que no completaste tu compra
              </h1>
              
              <p style="color:#94a3b8;font-size:14px;line-height:1.6;margin:0 0 20px;">
                Tus entradas para <strong style="color:#ffffff;">${order.event.title}</strong> siguen reservadas para ti por tiempo limitado.
              </p>

              <div style="background-color:#0A1F2E;padding:16px;border-radius:12px;margin:20px 0;border:1px solid rgba(255,255,255,0.05);text-align:left;">
                <p style="margin:0 0 6px;font-size:13px;color:#94a3b8;">Código de Orden: <strong style="color:#C5A059;font-family:monospace;">${order.code}</strong></p>
                <p style="margin:0 0 6px;font-size:13px;color:#94a3b8;">Monto Total: <strong style="color:#ffffff;">${formatPrice(Number(order.total))}</strong></p>
                <p style="margin:0;font-size:12px;color:#64748b;">Aceptamos Yape, Plin y Transferencia bancaria.</p>
              </div>

              <div style="margin:30px 0 10px;">
                <a href="${checkoutUrl}" 
                   style="background-color:#0F4C81;color:#ffffff;padding:14px 28px;border-radius:10px;text-decoration:none;font-weight:bold;font-size:13px;display:inline-block;text-transform:uppercase;letter-spacing:0.5px;">
                  Completar mi Compra Ahora →
                </a>
              </div>

              <p style="color:#64748b;font-size:11px;margin-top:20px;">
                Si ya realizaste el abono, recuerda enviar tu comprobante para emitir tus QRs de acceso.
              </p>
            </div>
          </div>
        `;

        await transporter.sendMail({
          from: `"GHL Lago Titicaca" <${gmailUser}>`,
          to: order.buyerEmail,
          subject: `¿Aún deseas tus entradas para ${order.event.title}? Tu reserva está esperando`,
          html,
        });

        await prisma.emailLog.update({
          where: { id: emailLog.id },
          data: { status: "SENT", sentAt: new Date() },
        });

        sentCount++;
      } catch (err: any) {
        console.error(`[abandoned-cart] Error con orden ${order.code}:`, err.message);
        await prisma.emailLog.update({
          where: { id: emailLog.id },
          data: { status: "FAILED", error: err.message },
        });
      }
    }

    return NextResponse.json({
      success: true,
      remindersSent: sentCount,
      ordersEvaluated: pendingOrders.length,
    });
  } catch (error: any) {
    console.error("[cron/abandoned-cart] Error crítico:", error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
