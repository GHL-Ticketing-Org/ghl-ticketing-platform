// lib/scan-log.ts
// ============================================================
// Registro centralizado de cada escaneo de personal.
// Guarda en ScanLog (con fecha/hora de Lima) y replica el movimiento
// al Data Warehouse de Google Sheets.
// ============================================================

import { prisma } from "@/lib/prisma";
import { syncScanLog } from "@/lib/google-sheets";
import { getLimaTimestamp } from "@/lib/dates";
import { runAfterResponse } from "@/lib/after-response";

export type ScanLogInput = {
  ticketId?: string | null;
  scannedById: string;
  result: string;
  rawPayload: string;
  ipAddress?: string | null;
  userAgent?: string | null;
  ticketCode?: string | null;
  eventTitle?: string | null;
  zoneName?: string | null;
  /** SECURITY = puerta | WAITER = mozo. */
  scanType?: "SECURITY" | "WAITER" | null;
  /** Nombre del cliente del ticket (no del personal que escanea). */
  clientName?: string | null;
  /** Consumos entregados/pendientes al momento del escaneo del mozo. */
  itemsSummary?: string | null;
  /** Detalle de la entrega concreta (una fila por producto/entrega en Sheets). */
  productName?: string | null;
  quantityDelivered?: number | null;
  quantityPending?: number | null;
};

export async function recordScanLog(input: ScanLogInput): Promise<string | null> {
  // createdAt guarda el instante absoluto (UTC en la BD); createdAtLima
  // es el valor legible que se muestra en auditoría y Google Sheets.
  const createdAt = new Date();
  const createdAtLima = getLimaTimestamp(createdAt);

  let logId: string | null = null;

  const baseScanData = {
    ticketId: input.ticketId ?? null,
    scannedById: input.scannedById,
    result: input.result,
    rawPayload: input.rawPayload,
    ipAddress: input.ipAddress || null,
    userAgent: input.userAgent || null,
    createdAt,
    createdAtLima,
  };

  try {
    const log = await prisma.scanLog.create({
      data: {
        ...baseScanData,
        scanType: input.scanType ?? null,
        clientName: input.clientName?.trim() || null,
        itemsSummary: input.itemsSummary?.trim() || null,
      },
    });
    logId = log.id;
  } catch (error) {
    const dbError = error as { code?: string; message?: string };
    const missingAuditColumns =
      dbError?.code === "P2022" ||
      /column .* does not exist|no existe la columna/i.test(dbError?.message ?? "");

    // Resiliencia durante el despliegue: si la migración de auditoría aún no
    // se aplicó, el escaneo se guarda igual y la fila de Google Sheets
    // conserva el tipo/cliente/ítems en memoria.
    if (missingAuditColumns) {
      try {
        const log = await prisma.scanLog.create({ data: baseScanData });
        logId = log.id;
      } catch (fallbackError) {
        console.error("[scan-log] No se pudo guardar el ScanLog:", fallbackError);
        return null;
      }
    } else {
      console.error("[scan-log] No se pudo guardar el ScanLog:", error);
      return null;
    }
  }

  // Google Sheets no debe retrasar al escáner: el registro en la BD ya
  // está guardado y la réplica al Data Warehouse se hace tras responder.
  await runAfterResponse(async () => {
    try {
      const scanner = await prisma.user.findUnique({
        where: { id: input.scannedById },
        select: { name: true, email: true },
      });

      await syncScanLog({
        ticketCode: input.ticketCode ?? null,
        eventTitle: input.eventTitle ?? null,
        zoneName: input.zoneName ?? null,
        scannedByName: scanner?.name || scanner?.email || "Personal",
        createdAtLima,
        result: input.result,
        scanType: input.scanType ?? null,
        clientName: input.clientName ?? null,
        itemsSummary: input.itemsSummary ?? null,
        productName: input.productName ?? null,
        quantityDelivered: input.quantityDelivered ?? null,
        quantityPending: input.quantityPending ?? null,
      });
    } catch (error) {
      console.error("[scan-log] Error sincronizando el escaneo con Sheets:", error);
    }
  });

  return logId;
}
