// app/api/cron/weekly-report/route.ts
// ============================================================
// CRON JOB — REPORTE SEMANAL PARA SUPERADMIN
// Programado para ejecutarse cada lunes a las 08:00 AM
// ============================================================

import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import nodemailer from "nodemailer";
import { formatPrice } from "@/lib/utils";
import { getGmailConfig } from "@/lib/env";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const authHeader = req.headers.get("authorization");
  if (!process.env.CRON_SECRET || authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);

    const [paidOrders, pendingOrders, usedTickets, superadmins] = await Promise.all([
      prisma.order.findMany({
        where: {
          status: "PAID",
          paidAt: { gte: sevenDaysAgo },
        },
        include: { event: true },
      }),
      prisma.order.count({
        where: {
          status: { in: ["PENDING", "AWAITING_CONFIRMATION"] },
          createdAt: { gte: sevenDaysAgo },
        },
      }),
      prisma.ticket.count({
        where: {
          status: "USED",
          scannedAt: { gte: sevenDaysAgo },
        },
      }),
      prisma.user.findMany({
        where: { role: { name: "SUPERADMIN" }, isActive: true },
        select: { email: true, name: true },
      }),
    ]);

    const totalRecaudado = paidOrders.reduce((sum, o) => sum + Number(o.total), 0);
    const baseImponible = totalRecaudado / 1.18;
    const igv = totalRecaudado - baseImponible;

    const { user: gmailUser, pass: gmailPass } = getGmailConfig();

    const recipientEmails = superadmins.map((u) => u.email).filter(Boolean);
    if (recipientEmails.length === 0) {
      recipientEmails.push(gmailUser);
    }

    const transporter = nodemailer.createTransport({
      service: "gmail",
      auth: {
        user: gmailUser,
        pass: gmailPass,
      },
    });

    const html = `
      <div style="background-color:#0A1F2E;padding:30px;font-family:Arial,sans-serif;color:#ffffff;">
        <div style="max-width:600px;margin:0 auto;background-color:#111E2A;border-radius:16px;border:1px solid rgba(255,255,255,0.1);padding:30px;">
          <h1 style="color:#C5A059;margin-top:0;font-size:22px;text-transform:uppercase;letter-spacing:1px;">
            GHL Lago Titicaca — Reporte Semanal de Ventas
          </h1>
          <p style="color:#94a3b8;font-size:14px;">Resumen consolidado de los últimos 7 días.</p>
          
          <table style="width:100%;margin:25px 0;border-collapse:collapse;">
            <tr style="border-bottom:1px solid rgba(255,255,255,0.1);">
              <td style="padding:12px 0;color:#94a3b8;">Total Recaudado (con IGV):</td>
              <td style="padding:12px 0;color:#C5A059;font-weight:bold;font-size:18px;text-align:right;">${formatPrice(totalRecaudado)}</td>
            </tr>
            <tr style="border-bottom:1px solid rgba(255,255,255,0.1);">
              <td style="padding:12px 0;color:#94a3b8;">Base Imponible (Subtotal):</td>
              <td style="padding:12px 0;color:#ffffff;font-weight:bold;text-align:right;">${formatPrice(baseImponible)}</td>
            </tr>
            <tr style="border-bottom:1px solid rgba(255,255,255,0.1);">
              <td style="padding:12px 0;color:#94a3b8;">IGV Estimado (18%):</td>
              <td style="padding:12px 0;color:#ffffff;font-weight:bold;text-align:right;">${formatPrice(igv)}</td>
            </tr>
            <tr style="border-bottom:1px solid rgba(255,255,255,0.1);">
              <td style="padding:12px 0;color:#94a3b8;">Órdenes Pagadas:</td>
              <td style="padding:12px 0;color:#10b981;font-weight:bold;text-align:right;">${paidOrders.length}</td>
            </tr>
            <tr style="border-bottom:1px solid rgba(255,255,255,0.1);">
              <td style="padding:12px 0;color:#94a3b8;">Órdenes Pendientes:</td>
              <td style="padding:12px 0;color:#f59e0b;font-weight:bold;text-align:right;">${pendingOrders}</td>
            </tr>
            <tr>
              <td style="padding:12px 0;color:#94a3b8;">Tickets Validados en Puerta:</td>
              <td style="padding:12px 0;color:#38bdf8;font-weight:bold;text-align:right;">${usedTickets}</td>
            </tr>
          </table>

          <div style="text-align:center;margin-top:30px;">
            <a href="${process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000"}/admin" 
               style="background-color:#0F4C81;color:#ffffff;padding:12px 25px;border-radius:8px;text-decoration:none;font-weight:bold;font-size:13px;display:inline-block;text-transform:uppercase;">
              Ir al Panel de Control
            </a>
          </div>
        </div>
      </div>
    `;

    if (recipientEmails.length > 0) {
      await transporter.sendMail({
        from: `"GHL Ticketing" <${gmailUser}>`,
        to: recipientEmails.join(", "),
        subject: `[GHL ERP] Reporte Semanal: ${formatPrice(totalRecaudado)} recaudados`,
        html,
      });
    }

    return NextResponse.json({
      success: true,
      sentTo: recipientEmails,
      recaudado: totalRecaudado,
      ordenesPagadas: paidOrders.length,
    });
  } catch (error: any) {
    console.error("[cron/weekly-report] Error:", error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
