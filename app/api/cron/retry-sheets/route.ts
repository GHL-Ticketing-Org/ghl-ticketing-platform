// app/api/cron/retry-sheets/route.ts
// ============================================================
// CRON JOB — REINTENTO DE SINCRONIZACIÓN CON GOOGLE SHEETS
// Ejecutado cada 5 minutos por Vercel Cron (ver vercel.json)
// ============================================================

import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { appendOrUpdateSheet, SheetRowPayload } from "@/lib/sheets";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  // Validación de seguridad para Cron Jobs
  const authHeader = req.headers.get("authorization");
  if (!process.env.CRON_SECRET || authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    // Buscar items pendientes o fallidos con menos de 3 reintentos
    const pendingItems = await prisma.sheetSyncQueue.findMany({
      where: {
        status: { in: ["PENDING", "FAILED"] },
        retries: { lt: 3 },
      },
      orderBy: { createdAt: "asc" },
      take: 20, // Lote por ejecución
    });

    if (pendingItems.length === 0) {
      return NextResponse.json({
        message: "No hay registros pendientes de sincronización.",
        processed: 0,
        timestamp: new Date().toISOString(),
      });
    }

    let successCount = 0;
    let failedCount = 0;
    const errors: string[] = [];

    for (const item of pendingItems) {
      try {
        const payload = item.payload as unknown as SheetRowPayload;
        await appendOrUpdateSheet(payload);

        await prisma.sheetSyncQueue.update({
          where: { id: item.id },
          data: {
            status: "SYNCED",
            lastError: null,
          },
        });
        successCount++;
      } catch (err: any) {
        failedCount++;
        const newRetries = item.retries + 1;
        await prisma.sheetSyncQueue.update({
          where: { id: item.id },
          data: {
            status: "FAILED",
            retries: newRetries,
            lastError: err?.message || "Error al reintentar Google Sheets",
          },
        });
        errors.push(`Item ${item.id} (Order ${item.orderId}): ${err?.message}`);
      }
    }

    return NextResponse.json({
      success: true,
      processed: pendingItems.length,
      synced: successCount,
      failed: failedCount,
      errors: errors.length > 0 ? errors : undefined,
      timestamp: new Date().toISOString(),
    });
  } catch (error: any) {
    console.error("[cron/retry-sheets] Error crítico:", error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
