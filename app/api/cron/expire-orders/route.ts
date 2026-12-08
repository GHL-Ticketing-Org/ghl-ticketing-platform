// app/api/cron/expire-orders/route.ts
// ============================================================
// CRON JOB — LIBERACIÓN DE STOCK DE ÓRDENES EXPIRADAS
// Ejecutado por Vercel Cron cada 15 minutos (ver vercel.json)
// También se puede ejecutar manualmente:
//   curl -H "Authorization: Bearer $CRON_SECRET" \
//        https://tu-dominio.vercel.app/api/cron/expire-orders
// ============================================================

import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export async function GET(req: Request) {
  // ✅ Validación del secreto — solo Vercel Cron o llamadas autorizadas
  const authHeader = req.headers.get("authorization");
  if (authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const now = new Date();

  // 1. Buscar todas las órdenes PENDING o AWAITING_CONFIRMATION que ya expiraron
  const expiredOrders = await prisma.order.findMany({
    where: {
      status: { in: ["PENDING", "AWAITING_CONFIRMATION"] },
      expiresAt: { lt: now },
    },
    include: {
      items: {
        where: { type: "TICKET" },
      },
    },
  });

  if (expiredOrders.length === 0) {
    return NextResponse.json({
      message: "No hay órdenes expiradas.",
      expired: 0,
      checkedAt: now.toISOString(),
    });
  }

  let expiredCount = 0;
  const errors: string[] = [];

  for (const order of expiredOrders) {
    try {
      await prisma.$transaction(async (tx) => {
        // 2. Marcar la orden como EXPIRED
        await tx.order.update({
          where: { id: order.id },
          data: { status: "EXPIRED" },
        });

        // 3. Cancelar cualquier ticket que exista en VALID para esta orden
        //    (ocurre en el flujo checkout que crea tickets en PENDING)
        await tx.ticket.updateMany({
          where: { orderId: order.id, status: "VALID" },
          data: { status: "CANCELLED" },
        });

        // 4. Liberar el stock por zona usando decrement atómico
        for (const item of order.items) {
          if (item.zoneId && item.quantity > 0) {
            // Asegurarse de que soldCount no quede negativo
            await tx.$executeRaw`
              UPDATE event_zones
              SET "soldCount" = GREATEST(0, "soldCount" - ${item.quantity})
              WHERE id = ${item.zoneId}
            `;
          }
        }
      });

      expiredCount++;
      console.log(`[cron/expire-orders] Orden ${order.code} expirada y stock liberado.`);
    } catch (err: any) {
      console.error(`[cron/expire-orders] Error procesando orden ${order.code}:`, err);
      errors.push(`${order.code}: ${err.message}`);
    }
  }

  return NextResponse.json({
    message: "Limpieza completada.",
    expired: expiredCount,
    errors: errors.length > 0 ? errors : undefined,
    checkedAt: now.toISOString(),
  });
}
