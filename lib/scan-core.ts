// lib/scan-core.ts
// ============================================================
// NÚCLEO DE ESCANEO QR (sin NextAuth/Next request).
// Lo usa app/actions/scan.ts (wrapper con sesión) y el script E2E.
//
// Reglas:
//  + El actor se recibe ya autenticado (userId/userRole).
//  + El JWT debe incluir eventId/zoneId y coincidir con el ticket.
//  + Seguridad permite el ingreso aunque la orden tenga saldo pendiente
//    (PENDING_BALANCE o amountPaid < total): el saldo se controla en mozos.
//  + Las órdenes sin ningún pago validado siguen bloqueadas.
//  + updateMany atómico para evitar dobles escaneos.
// ============================================================

import { prisma } from "@/lib/prisma";
import { verifyQrToken } from "@/lib/qr";
import { formatLimaDateTime } from "@/lib/dates";
import { syncTicketScan } from "@/lib/google-sheets";
import { recordScanLog } from "@/lib/scan-log";
import { runAfterResponse } from "@/lib/after-response";

export type ScanUserRole = "SCANNER" | "WAITER" | "SUPERADMIN";

export interface ExecuteScanInput {
  qrPayload: string;
  userId: string;
  userRole: ScanUserRole;
  ipAddress: string;
  userAgent: string;
}

export async function executeScan(input: ExecuteScanInput) {
  const { qrPayload, userId, userRole, ipAddress, userAgent } = input;

  // Registra TODOS los intentos de escaneo (éxito, inválido, ya usado, etc.)
  // con el personal que lo realizó y la hora exacta de Lima.
  const scanType: "WAITER" | "SECURITY" = userRole === "WAITER" ? "WAITER" : "SECURITY";

  const writeScanLog = (
    result: string,
    extra?: {
      ticketId?: string | null;
      ticketCode?: string | null;
      eventTitle?: string | null;
      zoneName?: string | null;
      clientName?: string | null;
    }
  ) =>
    recordScanLog({
      scannedById: userId,
      result,
      rawPayload: qrPayload,
      ipAddress,
      userAgent,
      scanType,
      ...extra,
    });

  let scannedTicketId: string | null = null;

  try {
    // 1. Verificar firma JWT
    const decoded = await verifyQrToken(qrPayload);
    if (!decoded.valid || !decoded.payload?.ticketCode) {
      await writeScanLog("INVALID");
      return { success: false as const, status: "INVALID" as const, message: "QR Falso o Inválido." };
    }

    const { ticketCode, eventId: tokenEventId, zoneId: tokenZoneId } = decoded.payload;

    // 2. El token debe traer contexto de evento y zona (tickets nuevos).
    if (!tokenEventId || !tokenZoneId) {
      await writeScanLog("INVALID", { ticketCode });
      return {
        success: false as const,
        status: "INVALID" as const,
        message: "QR sin contexto de evento. Solicita un ticket actualizado.",
      };
    }

    // 3. Buscar ticket e incluir el evento y la zona.
    //    Seguridad NO necesita los consumos: no se consultan para evitar
    //    cargar datos innecesarios y mantener la pantalla enfocada en el
    //    nombre y la zona.
    const ticket = await prisma.ticket.findUnique({
      where: { code: ticketCode },
      include: {
        zone: true,
        order: {
          include: {
            event: true,
          },
        },
      },
    });

    if (!ticket) {
      await writeScanLog("NOT_FOUND", { ticketCode });
      return {
        success: false as const,
        status: "NOT_FOUND" as const,
        message: "Ticket no existe en el sistema.",
      };
    }

    scannedTicketId = ticket.id;

    // 4. El QR debe corresponder al evento y zona reales del ticket.
    if (
      ticket.order.eventId !== tokenEventId ||
      ticket.zoneId !== tokenZoneId ||
      ticket.zone.eventId !== tokenEventId
    ) {
      await writeScanLog("INVALID", {
        ticketId: ticket.id,
        ticketCode: ticket.code,
        eventTitle: ticket.order.event.title,
        zoneName: ticket.zone.name,
        clientName: ticket.ownerName,
      });
      return {
        success: false as const,
        status: "INVALID" as const,
        message: "El QR no corresponde al evento o zona del ticket.",
        ticket,
      };
    }

    // 4b. EVENTO SIN VALIDACIÓN DE SEGURIDAD: el portero no consume el
    //     ticket. Muestra acceso libre y el Mozo será el único filtro.
    //     Aun así se registra si el QR ya había sido usado (Duplicado),
    //     sin bloquear el acceso.
    if (scanType === "SECURITY" && ticket.order.event.requireSecurityScan === false) {
      const alreadyScanned = ticket.status === "USED";
      await writeScanLog(alreadyScanned ? "USED" : "SUCCESS", {
        ticketId: ticket.id,
        ticketCode: ticket.code,
        eventTitle: ticket.order.event.title,
        zoneName: ticket.zone.name,
        clientName: ticket.ownerName,
      });
      return {
        success: true as const,
        status: "VALID" as const,
        message: alreadyScanned
          ? "Acceso Libre (QR ya registrado)"
          : "Acceso Libre (Escaneo no requerido)",
        pendingBalance: Math.max(
          Number(ticket.order.total ?? 0) - Number(ticket.order.amountPaid ?? 0),
          0
        ),
        ticket,
      };
    }

    // 5. Puerta de pago: solo se bloquea la orden SIN pago validado. Una
    //    orden PAID o con adelanto (PENDING_BALANCE) sí habilita el acceso.
    //    La expiración solo aplica a órdenes no pagadas: confirmPayment no
    //    limpia expiresAt y un ticket PAID legítimo se escanea días después.
    const orderTotal = Number(ticket.order.total ?? 0);
    const amountPaid = Number(ticket.order.amountPaid ?? 0);
    const pendingBalance = Math.max(orderTotal - amountPaid, 0);

    // Plan 50% / pago parcial: la orden quedó reservada con adelanto y saldo
    // en puerta. SEGURIDAD DEBE DEJAR PASAR: el control del saldo ocurre en
    // la pantalla de Mozos antes de entregar consumos.
    const isPartialPayment =
      ticket.order.status === "PENDING_BALANCE" || pendingBalance > 0.009;

    if (ticket.order.status !== "PAID" && ticket.order.status !== "PENDING_BALANCE") {
      if (ticket.order.expiresAt && ticket.order.expiresAt.getTime() < Date.now()) {
        await writeScanLog("INVALID", {
          ticketId: ticket.id,
          ticketCode: ticket.code,
          eventTitle: ticket.order.event.title,
          zoneName: ticket.zone.name,
          clientName: ticket.ownerName,
        });
        return {
          success: false as const,
          status: "INVALID" as const,
          message: "La orden expiró. Solicita un nuevo ticket.",
          ticket,
        };
      }

      await writeScanLog("INVALID", {
        ticketId: ticket.id,
        ticketCode: ticket.code,
        eventTitle: ticket.order.event.title,
        zoneName: ticket.zone.name,
        clientName: ticket.ownerName,
      });
      return {
        success: false as const,
        status: "INVALID" as const,
        message: "La orden no está pagada. No se permite el acceso.",
        ticket,
      };
    }

    // 5b. Saldo pendiente NO bloquea el ingreso: solo se informa en la
    //     auditoría y se muestra como advertencia (no se entregan consumos
    //     hasta que el mozo confirme el pago total).
    if (isPartialPayment) {
      console.log(
        `[scan] Ticket ${ticket.code} ingresa con saldo pendiente: S/ ${pendingBalance.toFixed(2)}`
      );
    }

    // 6. VALIDACIÓN DE VENTANA DE TIEMPO
    //    scanStartTime/scanEndTime son timestamps absolutos.
    const event = ticket.order.event;
    const now = new Date();

    if (event.scanStartTime && now < event.scanStartTime) {
      await writeScanLog("INVALID", {
        ticketId: ticket.id,
        ticketCode: ticket.code,
        eventTitle: event.title,
        zoneName: ticket.zone.name,
        clientName: ticket.ownerName,
      });
      return { success: false as const, status: "INVALID" as const, message: `Aún no es hora de ingreso.` };
    }
    if (event.scanEndTime && now > event.scanEndTime) {
      await writeScanLog("INVALID", {
        ticketId: ticket.id,
        ticketCode: ticket.code,
        eventTitle: event.title,
        zoneName: ticket.zone.name,
        clientName: ticket.ownerName,
      });
      return {
        success: false as const,
        status: "INVALID" as const,
        message: `El tiempo de ingreso ya finalizó.`,
      };
    }

    // 7. Validar estado
    if (ticket.status === "USED") {
      await writeScanLog("USED", {
        ticketId: ticket.id,
        ticketCode: ticket.code,
        eventTitle: event.title,
        zoneName: ticket.zone.name,
        clientName: ticket.ownerName,
      });
      return {
        success: false as const,
        status: "USED" as const,
        message: `Ticket ya fue escaneado el ${
          ticket.scannedAt
            ? formatLimaDateTime(ticket.scannedAt)
            : "anteriormente"
        }`,
        ticket,
      };
    }

    if (ticket.status === "CANCELLED") {
      await writeScanLog("CANCELLED", {
        ticketId: ticket.id,
        ticketCode: ticket.code,
        eventTitle: event.title,
        zoneName: ticket.zone.name,
        clientName: ticket.ownerName,
      });
      return {
        success: false as const,
        status: "CANCELLED" as const,
        message: "Este ticket está cancelado.",
        ticket,
      };
    }

    // 8. Marcar como USED — guard atómico
    const scanTime = new Date();
    const updated = await prisma.ticket.updateMany({
      where: { id: ticket.id, status: "VALID" },
      data: {
        status: "USED",
        scannedAt: scanTime,
        scannedById: userId,
        scanType,
      },
    });

    if (updated.count === 0) {
      await writeScanLog("USED", {
        ticketId: ticket.id,
        ticketCode: ticket.code,
        eventTitle: ticket.order.event.title,
        zoneName: ticket.zone.name,
        clientName: ticket.ownerName,
      });
      return {
        success: false as const,
        status: "USED" as const,
        message: "Este ticket acaba de ser usado en otro dispositivo.",
        ticket,
      };
    }

    // 9. Auditoría ScanLog + Data Warehouse
    await writeScanLog("SUCCESS", {
      ticketId: ticket.id,
      ticketCode: ticket.code,
      eventTitle: ticket.order.event.title,
      zoneName:
        ticket.order.event.accessModel === "FREE_ENTRY"
          ? "Consumo"
          : ticket.zone.name,
      clientName: ticket.ownerName,
    });

    // 9b + 10. Auditoría forense y Google Sheets NO bloquean al escáner:
    //           se ejecutan con `after()` cuando el usuario ya recibió el OK.
    await runAfterResponse(async () => {
      try {
        await prisma.auditLog.create({
          data: {
            actorId: userId,
            action: "SCAN_TICKET",
            entity: "Ticket",
            entityId: ticket.id,
            before: { status: "VALID" },
            after: {
              status: "USED",
              scanType,
              scannedAt: scanTime.toISOString(),
              orderCode: ticket.order.code,
              zoneName: ticket.zone.name,
            },
            ipAddress,
            userAgent,
          },
        });
      } catch (e) {
        console.error("[scan] AuditLog falló (no crítico):", e);
      }

      try {
        const guard = await prisma.user.findUnique({
          where: { id: userId },
          select: { name: true, email: true },
        });
        const scannerName =
          guard?.name ||
          guard?.email ||
          (userRole === "WAITER" ? "Mozo" : "Seguridad");
        const isFreeEntry = ticket.order.event.accessModel === "FREE_ENTRY";

        await syncTicketScan({
          ticketCode: ticket.code,
          orderCode: ticket.order.code,
          eventTitle: ticket.order.event.title,
          zoneName: isFreeEntry ? "Consumo" : ticket.zone?.name || "General",
          buyerName: ticket.order.buyerName,
          ownerName: ticket.ownerName,
          scannedByName: scannerName,
          scannedAt: scanTime,
          isFreeEntry,
          requireSecurityScan: ticket.order.event.requireSecurityScan,
          validatedBy: scanType === "SECURITY" ? "Seguridad" : "Mozo",
          ipAddress,
          userAgent,
        });
        console.log(`[scan] Ticket ${ticket.code} sincronizado a USADO en Sheets.`);
      } catch (e: unknown) {
        console.error("[scan] Error actualizando Sheet (Scan):", (e as Error)?.message || e);
      }
    });

    // Reutilizamos el ticket ya cargado: evitamos una consulta extra de refresco.
    return {
      success: true as const,
      status: "VALID" as const,
      message:
        scanType === "SECURITY"
          ? `Acceso Permitido. ${ticket.ownerName}`
          : "¡Acceso Permitido!",
      pendingBalance,
      ticket: {
        ...ticket,
        status: "USED" as const,
        scannedAt: scanTime,
        scannedById: userId,
        scanType,
      },
    };
  } catch (error: unknown) {
    console.error("[scan] Error detallado:", error);
    await writeScanLog("ERROR", { ticketId: scannedTicketId });
    return {
      success: false as const,
      status: "ERROR" as const,
      message: `Error: ${(error as Error)?.message || "Desconocido"}`,
    };
  }
}

export type ExecuteScanResult = Awaited<ReturnType<typeof executeScan>>;
