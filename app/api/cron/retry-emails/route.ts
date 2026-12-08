// app/api/cron/retry-emails/route.ts
// ============================================================
// CRON JOB — REINTENTO DE ENVÍO DE CORREOS FALLIDOS
//
// Busca EmailLog con status FAILED o PENDING con más de 5 minutos
// de antigüedad (correos que nunca llegaron a enviarse, p. ej.
// por timeout de Vercel) y los reintenta.
//
// Límite: máximo 3 intentos por correo (evita spam accidental).
//
// Configuración en vercel.json:
//   { "path": "/api/cron/retry-emails", "schedule": "*/15 * * * *" }
// (cada 15 minutos — requiere Vercel Pro para crons frecuentes;
//  en Hobby se puede ejecutar manualmente desde /admin/auditoria
//  o ajustar a "0 * * * *" para 1 vez por hora en plan gratuito)
// ============================================================

import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { sendTicketsEmail } from "@/app/actions/email";

export const dynamic = "force-dynamic";
// ✅ Extender timeout máximo (60s) para este endpoint de cron
export const maxDuration = 60;

export async function GET(req: Request) {
  // Validación de seguridad — mismo patrón que retry-sheets
  const authHeader = req.headers.get("authorization");
  if (!process.env.CRON_SECRET || authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const fiveMinutesAgo = new Date(Date.now() - 5 * 60 * 1000);

    // Buscar correos fallidos o atascados en PENDING hace más de 5 minutos
    // Límite de 3 intentos para evitar spam accidental
    const failedEmails = await prisma.emailLog.findMany({
      where: {
        status: { in: ["FAILED", "PENDING"] },
        template: "tickets-link",
        createdAt: { lt: fiveMinutesAgo },
        orderId: { not: null },
        // Excluir los que ya tienen demasiados intentos registrados
        // (si hay 3+ logs FAILED para la misma orden, no reintentar)
      },
      orderBy: { createdAt: "asc" },
      take: 10, // Lote conservador — cada correo puede tardar ~5s
      select: {
        id: true,
        orderId: true,
        to: true,
        status: true,
        createdAt: true,
      },
    });

    if (failedEmails.length === 0) {
      return NextResponse.json({
        message: "No hay correos pendientes de reintento.",
        processed: 0,
        timestamp: new Date().toISOString(),
      });
    }

    let successCount = 0;
    let failedCount = 0;
    const errors: string[] = [];

    for (const emailLog of failedEmails) {
      if (!emailLog.orderId) continue;

      // Verificar cuántos intentos previos FAILED existen para esta orden
      const previousAttempts = await prisma.emailLog.count({
        where: {
          orderId: emailLog.orderId,
          template: "tickets-link",
          status: "FAILED",
        },
      });

      // ✅ LÍMITE DE REINTENTOS: Si ya falló 3 veces, marcar y saltar
      if (previousAttempts >= 3) {
        console.warn(
          `[cron/retry-emails] Orden ${emailLog.orderId} tiene ${previousAttempts} intentos fallidos. Saltando.`
        );
        // Marcar el log actual como FAILED para que no se siga seleccionando
        await prisma.emailLog
          .update({
            where: { id: emailLog.id },
            data: {
              status: "FAILED",
              error: `Máximo de reintentos alcanzado (${previousAttempts} intentos previos).`,
            },
          })
          .catch(() => {});
        failedCount++;
        continue;
      }

      try {
        console.log(
          `[cron/retry-emails] Reintentando correo para orden ${emailLog.orderId} (intento ${previousAttempts + 1}/3)`
        );

        // Marcar el log actual como FAILED antes de crear uno nuevo
        // (sendTicketsEmail crea su propio log nuevo en PENDING)
        await prisma.emailLog
          .update({
            where: { id: emailLog.id },
            data: {
              status: "FAILED",
              error: "Superado por reintento automático del cron.",
            },
          })
          .catch(() => {});

        const result = await sendTicketsEmail(emailLog.orderId);

        if (result.success) {
          successCount++;
          console.log(`[cron/retry-emails] ✅ Correo reenviado a ${emailLog.to}`);
        } else if (result.skipped) {
          successCount++;
          console.log(`[cron/retry-emails] ✅ Correo ya enviado (skipped) para orden ${emailLog.orderId}`);
        } else {
          failedCount++;
          errors.push(`Orden ${emailLog.orderId}: ${result.error}`);
        }
      } catch (err: any) {
        failedCount++;
        errors.push(`Orden ${emailLog.orderId}: ${err.message}`);
        console.error(`[cron/retry-emails] Error en reintento:`, err.message);
      }
    }

    return NextResponse.json({
      success: true,
      processed: failedEmails.length,
      sent: successCount,
      failed: failedCount,
      errors: errors.length > 0 ? errors : undefined,
      timestamp: new Date().toISOString(),
    });
  } catch (error: any) {
    console.error("[cron/retry-emails] Error crítico:", error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
