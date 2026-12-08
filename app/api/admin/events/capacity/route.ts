// app/api/admin/events/capacity/route.ts
// ============================================================
// HABILITAR MÁS ENTRADAS (AMPLIACIÓN MANUAL DE AFORO)
//
// POST { eventId, addedCapacity }
//  + Solo SUPERADMIN.
//  + Suma el aforo, reactiva el evento (PUBLISHED) y deja un
//    registro forense en EventCapacityLog y AuditLog.
// ============================================================

import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { auth } from "@/auth";
import { AuthorizationError, requireRole } from "@/lib/auth-guard";
import { prisma } from "@/lib/prisma";
import { formatPeruTs, syncAuditoria, syncCapacityLog, syncEvento } from "@/lib/google-sheets";
import { runAfterResponse } from "@/lib/after-response";
import { distributeCapacityToZones } from "@/lib/event-capacity";

export const dynamic = "force-dynamic";

const MAX_CAPACITY_INCREASE = 100_000;

export async function POST(req: Request) {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: "No autenticado." }, { status: 401 });
  }

  let adminId: string;
  try {
    const authorized = await requireRole("SUPERADMIN");
    adminId = authorized.userId;
  } catch (error) {
    if (error instanceof AuthorizationError) {
      return NextResponse.json(
        { error: "No autorizado. Se requiere rol SUPERADMIN." },
        { status: 403 }
      );
    }
    throw error;
  }

  try {
    const body = await req.json().catch(() => ({}));
    const eventId = String(body?.eventId ?? "").trim();
    const parsedCapacity = Number(body?.addedCapacity);

    if (!eventId) {
      return NextResponse.json(
        { error: "Falta el ID del evento." },
        { status: 400 }
      );
    }

    if (!Number.isFinite(parsedCapacity) || parsedCapacity <= 0) {
      return NextResponse.json(
        { error: "La cantidad de entradas debe ser un número mayor a 0." },
        { status: 400 }
      );
    }

    const addedCapacity = Math.trunc(parsedCapacity);
    if (addedCapacity > MAX_CAPACITY_INCREASE) {
      return NextResponse.json(
        {
          error: `No puedes habilitar más de ${MAX_CAPACITY_INCREASE.toLocaleString(
            "es-PE"
          )} entradas en una sola operación.`,
        },
        { status: 400 }
      );
    }

    const current = await prisma.event.findUnique({ where: { id: eventId } });
    if (!current) {
      return NextResponse.json(
        { error: "Evento no encontrado." },
        { status: 404 }
      );
    }

    const headers = req.headers;
    const ipAddress =
      headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
      headers.get("x-real-ip") ||
      "";
    const userAgent = headers.get("user-agent") || "";

    const result = await prisma.$transaction(async (tx) => {
      // Amplía el aforo real de las zonas para que el checkout y la página
      // pública dejen de considerarlo agotado inmediatamente.
      const zoneIncreases = await distributeCapacityToZones(
        tx,
        eventId,
        addedCapacity
      );

      const updated = await tx.event.update({
        where: { id: eventId },
        data: {
          maxCapacity: { increment: addedCapacity },
          status: "PUBLISHED",
        },
      });

      const loggedAt = new Date();
      const log = await tx.eventCapacityLog.create({
        data: {
          eventId,
          addedCapacity,
          createdAt: loggedAt,
          createdAtLima: formatPeruTs(loggedAt),
          adminId,
        },
      });

      await tx.auditLog.create({
        data: {
          actorId: adminId,
          action: "EVENT_CAPACITY_INCREASED",
          entity: "Event",
          entityId: eventId,
          before: {
            maxCapacity: current.maxCapacity,
            status: current.status,
          },
          after: {
            maxCapacity: updated.maxCapacity,
            status: updated.status,
            addedCapacity,
            zones: zoneIncreases,
            capacityLogId: log.id,
            capacityLogCreatedAt: log.createdAt.toISOString(),
            capacityLogCreatedAtLima: formatPeruTs(log.createdAt),
          },
          ipAddress: ipAddress || null,
          userAgent: userAgent || null,
        },
      });

      return { updated, log, zoneIncreases };
    });

    revalidatePath("/admin/eventos");
    revalidatePath(`/admin/eventos/${eventId}`);
    revalidatePath("/eventos");
    revalidatePath(`/eventos/${result.updated.slug}`);
    revalidatePath("/");

    await runAfterResponse(async () => {
      try {
        const adminUser = await prisma.user.findUnique({
          where: { id: adminId },
          select: { name: true, email: true },
        });
        const actorName = adminUser?.name || adminUser?.email || "Admin";

        await syncEvento({
          id: result.updated.id,
          titulo: result.updated.title,
          tipo: result.updated.type,
          modeloAcceso: result.updated.accessModel,
          fechaInicio: formatPeruTs(result.updated.startsAt),
          fechaFin: formatPeruTs(result.updated.endsAt),
          aforo: result.updated.maxCapacity,
          estado: result.updated.status,
          requiereEscaneoSeguridad: result.updated.requireSecurityScan,
          ultimaAmpliacionAforo: `+${addedCapacity} (${formatPeruTs(
            result.log.createdAt
          )})`,
        });

        await syncCapacityLog({
          evento: result.updated.title,
          addedCapacity,
          createdAtLima:
            result.log.createdAtLima ?? formatPeruTs(result.log.createdAt),
          admin: actorName,
        });

        await syncAuditoria({
          entityId: eventId,
          accion: "EVENT_CAPACITY_INCREASED",
          entidad: "Event",
          actor: actorName,
          valorAnterior: {
            maxCapacity: current.maxCapacity,
            status: current.status,
          },
          valorNuevo: {
            maxCapacity: result.updated.maxCapacity,
            status: result.updated.status,
            addedCapacity,
            zonas: result.zoneIncreases,
            capacityLogId: result.log.id,
          },
          fechaHora: formatPeruTs(new Date()),
          ip: ipAddress,
          resultado: "OK",
        });
      } catch (sheetError: any) {
        console.error(
          "[events/capacity] Error sincronizando la ampliación con Sheets:",
          sheetError?.message || sheetError
        );
      }
    });

    console.log(
      `[events/capacity] Evento "${result.updated.title}": aforo ampliado a ${result.updated.maxCapacity} (+${addedCapacity}) por ${adminId}. Estado: ${result.updated.status}.`
    );

    return NextResponse.json({
      success: true,
      eventId,
      addedCapacity,
      maxCapacity: result.updated.maxCapacity,
      status: result.updated.status,
      zones: result.zoneIncreases,
      logId: result.log.id,
      createdAt: result.log.createdAt.toISOString(),
      createdAtLima: formatPeruTs(result.log.createdAt),
    });
  } catch (error: any) {
    console.error("[events/capacity] Error ampliando aforo:", error);
    return NextResponse.json(
      {
        error:
          error?.message || "Error inesperado al habilitar más entradas.",
      },
      { status: 500 }
    );
  }
}
