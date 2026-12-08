// app/actions/scan.ts
// ============================================================
// ESCANEO QR — WRAPPER DE SESIÓN/HTTP
//
// La lógica de negocio vive en lib/scan-core.ts para poder
// probarla E2E sin contexto de request. Este archivo solo:
//  1. valida sesión y rol,
//  2. captura IP/user-agent,
//  3. delega en executeScan con el userId de la sesión,
//  4. revalida las rutas afectadas.
// ============================================================

"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { executeScan, type ScanUserRole } from "@/lib/scan-core";

export async function processScan(qrPayload: string) {
  const session = await auth();
  const userRole = session?.user?.role;

  if (
    !session?.user ||
    (userRole !== "SCANNER" && userRole !== "SUPERADMIN" && userRole !== "WAITER")
  ) {
    return {
      success: false,
      status: "ERROR",
      message: "No tienes permisos de escaneo (se requiere rol de Seguridad o Mozo).",
    };
  }

  const userId = session.user.id;
  if (!userId) {
    return {
      success: false,
      status: "ERROR",
      message: "Sesión inválida: no se pudo identificar al usuario.",
    };
  }

  let ipAddress = "unknown";
  let userAgent = "unknown";
  try {
    const headersList = await headers();
    ipAddress =
      headersList.get("x-forwarded-for")?.split(",")[0].trim() ??
      headersList.get("x-real-ip") ??
      "unknown";
    userAgent = headersList.get("user-agent") ?? "unknown";
  } catch {}

  const result = await executeScan({
    qrPayload,
    userId,
    userRole: userRole as ScanUserRole,
    ipAddress,
    userAgent,
  });

  // Dato solo de presentación: zonas activas del evento. Permite ocultar la
  // etiqueta "Zona" cuando no hay entradas diferenciadas. No altera la
  // validación del escaneo.
  let eventZoneCount: number | undefined;
  if ("ticket" in result && result.ticket) {
    const event = result.ticket.order.event;
    if (
      event.accessModel === "FREE_ENTRY" ||
      event.accessModel === "RESERVATION"
    ) {
      eventZoneCount = 0;
    } else {
      eventZoneCount = await prisma.eventZone.count({
        where: { eventId: event.id, isActive: true },
      });
    }
  }

  if (result.success) {
    revalidatePath("/admin");
    revalidatePath("/coordinador");
    revalidatePath("/mozos");
  }

  return eventZoneCount === undefined
    ? result
    : { ...result, eventZoneCount };
}
