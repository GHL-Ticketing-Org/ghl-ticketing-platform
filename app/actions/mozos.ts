// app/actions/mozos.ts
// ============================================================
// ACCIONES DEL MOZO — CONSULTA Y ENTREGA DE PRODUCTOS
//
// CAMBIOS DE SEGURIDAD Y KERMÉS:
// + getOrderDetails: permite vouchers de Kermés (FREE_ENTRY o notes="VOUCHER_CONSUMO_KERMES")
//   sin exigir ingreso previo por puerta de seguridad.
// + Si el voucher de Kermés está VALID al consultar, lo actualiza a USED con
//   scannedAt y scanType: "WAITER" para trazabilidad total.
// + deliverProduct: usa requireRole("WAITER", "SUPERADMIN").
// + Anti-fraude: bloquea la entrega si la orden tiene saldo pendiente y
//   registra cada entrega en DeliveryLog (waiterId, cantidad, deliveredAt)
//   dentro de una transacción serializable para evitar dobles entregas.
// + getOrderDetails devuelve el saldo y el historial de entregas por ítem
//   (quién y a qué hora) para que los mozos coordinen la misma mesa.
// + AuditLog forense: registra cada entrega y escaneo con IP y actor.
// ============================================================

"use server";

import { prisma } from "@/lib/prisma";
import { verifyQrToken } from "@/lib/qr";
import { revalidatePath } from "next/cache";
import { auth } from "@/auth";
import { requireRole } from "@/lib/auth-guard";
import { headers } from "next/headers";
import { getPeruDate } from "@/lib/dates";
import { recordScanLog } from "@/lib/scan-log";
import { formatPeruTs, syncAuditoria, syncConsumo } from "@/lib/google-sheets";
import { resolveActorName } from "@/lib/audit-actor";
import { runAfterResponse } from "@/lib/after-response";
import { resolveOrderItemName } from "@/lib/order-items";

type DeliveryContext = {
  ticketId: string | null;
  ticketCode: string;
  clientName: string;
  zoneName: string;
  orderCode: string;
  eventTitle: string;
  productName: string;
  itemQuantity: number;
  unitPrice: number;
  deliveredAt: Date;
  previousDelivered: number;
};

export async function getOrderDetails(
  qrPayload: string,
  options?: { silent?: boolean }
) {
  // `silent` se usa para refrescar la comanda en tiempo real sin escribir
  // un ScanLog adicional ni volver a marcar el ticket.
  const silent = options?.silent === true;
  try {
    const session = await auth();
    // @ts-ignore
    const userRole = session?.user?.role;
    // @ts-ignore
    const scannedById = session?.user?.id as string | undefined;
    if (
      !session ||
      !scannedById ||
      (userRole !== "WAITER" && userRole !== "SUPERADMIN")
    ) {
      return { success: false, message: "No tienes permisos de mozo." };
    }

    const decoded = await verifyQrToken(qrPayload);
    if (!decoded.valid || !decoded.payload?.ticketCode) {
      await recordScanLog({
        ticketId: null,
        scannedById,
        result: "INVALID",
        rawPayload: qrPayload,
        scanType: "WAITER",
      });
      return { success: false, message: "QR Inválido." };
    }

    const ticket = await prisma.ticket.findUnique({
      where: { code: decoded.payload.ticketCode },
      // Proyección exacta de lo que necesita la pantalla del mozo.
      select: {
        id: true,
        code: true,
        ownerName: true,
        status: true,
        scannedAt: true,
        notes: true,
        zone: { select: { name: true } },
        order: {
          select: {
            code: true,
            buyerName: true,
            status: true,
            isCollaboratorOrder: true,
            total: true,
            amountPaid: true,
            event: {
              select: {
                title: true,
                startsAt: true,
                accessModel: true,
                requireSecurityScan: true,
                // Solo para decidir si la zona aporta información en la UI.
                zones: {
                  where: { isActive: true },
                  select: { id: true },
                },
              },
            },
            items: {
              select: {
                id: true,
                quantity: true,
                type: true,
                deliveredQuantity: true,
                zone: { select: { name: true } },
                product: {
                  select: {
                    customName: true,
                    catalogItem: { select: { name: true } },
                  },
                },
                deliveryLogs: {
                  select: {
                    id: true,
                    quantityDelivered: true,
                    deliveredAt: true,
                    waiter: { select: { name: true, email: true } },
                  },
                  orderBy: { deliveredAt: "asc" },
                },
              },
            },
          },
        },
      },
    });

    if (!ticket) {
      return { success: false, message: "Ticket no encontrado." };
    }

    const isKermes =
      ticket.order.event.accessModel === "FREE_ENTRY" ||
      ticket.notes === "VOUCHER_CONSUMO_KERMES";

    // Si el evento no exige seguridad, el Mozo es el único filtro y valida
    // el QR aunque el ticket siga en estado VALID.
    const securityScanRequired = ticket.order.event.requireSecurityScan !== false;

    // 1. REGLA DE ORO: Validar que haya pasado por seguridad (solo para
    //    eventos con entrada controlada y escaneo de seguridad habilitado).
    if (ticket.status === "VALID" && !isKermes && securityScanRequired) {
      if (!silent) {
        await recordScanLog({
          ticketId: ticket.id,
          scannedById,
          result: "DENIED_SECURITY",
          rawPayload: qrPayload,
          ticketCode: ticket.code,
          eventTitle: ticket.order.event.title,
          zoneName: ticket.zone.name,
          scanType: "WAITER",
          clientName: ticket.ownerName || ticket.order.buyerName,
        });
      }
      return {
        success: false,
        message: "Pase por seguridad primero: el cliente aún no ha ingresado por puerta.",
      };
    }

    if (ticket.status === "CANCELLED") {
      if (!silent) {
        await recordScanLog({
          ticketId: ticket.id,
          scannedById,
          result: "CANCELLED",
          rawPayload: qrPayload,
          ticketCode: ticket.code,
          eventTitle: ticket.order.event.title,
          zoneName: ticket.zone.name,
          scanType: "WAITER",
          clientName: ticket.ownerName || ticket.order.buyerName,
        });
      }
      return { success: false, message: "Ticket CANCELADO. No entregar nada." };
    }

    // 2. Validación obligatoria del Mozo. Si es voucher de Kermés o el evento
    //    no requiere seguridad, el Mozo registra el escaneo con fecha/hora real.
    if ((isKermes || !securityScanRequired) && ticket.status === "VALID") {
      const scanTime = getPeruDate();
      await prisma.ticket.update({
        where: { id: ticket.id },
        data: {
          status: "USED",
          scannedAt: scanTime,
          scannedById,
          scanType: "WAITER",
        },
      });
      ticket.status = "USED";
      ticket.scannedAt = scanTime;
    }

    // 3. Mapear items con su cantidad entregada y el detalle de cada entrega
    //    (quién la hizo y a qué hora) para evitar dobles entregas entre mozos.
    const items = ticket.order.items.map((item) => {
      const delivered = item.deliveryLogs.reduce((acc, log) => acc + log.quantityDelivered, 0);
      const deliveryLogs = item.deliveryLogs.map((log) => ({
        id: log.id,
        quantity: log.quantityDelivered,
        waiterName: log.waiter?.name || log.waiter?.email || "Mozo",
        deliveredAt: log.deliveredAt.toISOString(),
      }));
      const lastDelivery = deliveryLogs.length
        ? deliveryLogs[deliveryLogs.length - 1]
        : null;

      return {
        id: item.id,
        quantity: item.quantity,
        deliveredQuantity: delivered,
        pendingQuantity: Math.max(0, item.quantity - delivered),
        type: item.type,
        name: resolveOrderItemName(item),
        deliveryLogs,
        lastDelivery,
      };
    });

    const orderTotal = Number(ticket.order.total ?? 0);
    const amountPaid = Number(ticket.order.amountPaid ?? 0);
    const pendingBalance = Math.max(orderTotal - amountPaid, 0);

    // Snapshot para Google Sheets: qué se entregó y qué falta al momento
    // exacto del escaneo del mozo.
    const itemsSummary = items
      .filter((item) => item.type !== "TICKET")
      .map(
        (item) =>
          `${item.name}: ${item.deliveredQuantity}/${item.quantity} entregado`
      )
      .join(" | ");

    if (!silent) {
      await recordScanLog({
        ticketId: ticket.id,
        scannedById,
        result: "SUCCESS",
        rawPayload: qrPayload,
        ticketCode: ticket.code,
        eventTitle: ticket.order.event.title,
        zoneName: isKermes ? "Consumo" : ticket.zone.name,
        scanType: "WAITER",
        clientName: ticket.ownerName || ticket.order.buyerName,
        itemsSummary,
      });
    }

    return {
      success: true,
      data: {
        ownerName: ticket.ownerName,
        buyerName: ticket.order.buyerName,
        orderStatus: ticket.order.status,
        zoneName: ticket.zone.name,
        accessModel: ticket.order.event.accessModel,
        eventZoneCount: ticket.order.event.zones.length,
        eventTitle: ticket.order.event.title,
        eventDate: ticket.order.event.startsAt,
        orderCode: ticket.order.code,
        orderTotal,
        amountPaid,
        pendingBalance,
        hasPendingBalance: pendingBalance > 0.009,
        requireSecurityScan: securityScanRequired,
        isKermes,
        isCollaboratorOrder: ticket.order.isCollaboratorOrder === true,
        items,
        refreshedAt: new Date().toISOString(),
      },
    };
  } catch (error) {
    console.error(error);
    return { success: false, message: "Error del sistema." };
  }
}

export async function deliverProduct(
  orderItemId: string,
  quantity: number,
  qrPayload: string
) {
  try {
    // ✅ GUARD DE ROL — solo WAITER y SUPERADMIN pueden registrar entregas
    const { userId: waiterId } = await requireRole("WAITER", "SUPERADMIN");

    // Verificar el QR del cliente: la entrega solo puede hacerse sobre un
    // ticket real y de la misma orden. Se re-verifica el estado de seguridad
    // en el servidor (no solo en la interfaz).
    const decoded = await verifyQrToken(qrPayload);
    if (!decoded.valid || !decoded.payload?.ticketCode) {
      return { success: false, message: "QR inválido. Vuelve a escanear el ticket." };
    }

    const scannedTicket = await prisma.ticket.findUnique({
      where: { code: decoded.payload.ticketCode },
      select: {
        id: true,
        status: true,
        orderId: true,
        notes: true,
        ownerName: true,
        order: {
          select: {
            buyerName: true,
            event: {
              select: { accessModel: true, requireSecurityScan: true },
            },
          },
        },
      },
    });

    if (!scannedTicket) {
      return { success: false, message: "Ticket no encontrado. Vuelve a escanear." };
    }

    // Capturar metadatos de red para trazabilidad forense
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

    if (!Number.isInteger(quantity) || quantity <= 0) {
      return { success: false, message: "Cantidad de entrega inválida." };
    }

    // 1-2. Verificar saldo, cantidad y registrar la entrega dentro de una
    //      transacción serializable: bloquea dobles entregas simultáneas
    //      (dos mozos escaneando la misma mesa a la vez).
    let deliveryLogId = "";
    let totalDelivered = 0;
    let canDeliver = 0;
    let deliveryContext: DeliveryContext | null = null;

    const runDelivery = () =>
      prisma.$transaction(
        async (tx) => {
          const orderItem = await tx.orderItem.findUnique({
            where: { id: orderItemId },
            include: {
              deliveryLogs: true,
              zone: { select: { name: true } },
              product: { include: { catalogItem: true } },
              order: {
                select: {
                  code: true,
                  buyerName: true,
                  total: true,
                  amountPaid: true,
                  event: {
                    select: {
                      title: true,
                      accessModel: true,
                      requireSecurityScan: true,
                    },
                  },
                  tickets: {
                    select: {
                      id: true,
                      code: true,
                      ownerName: true,
                    },
                    orderBy: { createdAt: "asc" },
                    take: 1,
                  },
                },
              },
            },
          });

          if (!orderItem) throw new Error("Ítem no encontrado.");

          if (orderItem.orderId !== scannedTicket.orderId) {
            throw new Error(
              "El ticket escaneado no pertenece a la orden de este consumo."
            );
          }

          if (scannedTicket.status === "CANCELLED") {
            throw new Error("Ticket CANCELADO. No entregar nada.");
          }

          const isKermes =
            scannedTicket.notes === "VOUCHER_CONSUMO_KERMES" ||
            orderItem.order.event.accessModel === "FREE_ENTRY";

          if (
            !isKermes &&
            orderItem.order.event.requireSecurityScan !== false &&
            scannedTicket.status === "VALID"
          ) {
            throw new Error(
              "Pase por seguridad primero: el cliente aún no ha ingresado por puerta."
            );
          }

          const orderTotal = Number(orderItem.order.total ?? 0);
          const amountPaid = Number(orderItem.order.amountPaid ?? 0);
          const pendingBalance = Math.max(orderTotal - amountPaid, 0);

          if (pendingBalance > 0.009) {
            throw new Error(
              `FALTA PAGO: S/ ${pendingBalance.toFixed(2)}. No entregar consumos hasta que cancele el total.`
            );
          }

          const delivered = orderItem.deliveryLogs.reduce(
            (acc, log) => acc + log.quantityDelivered,
            0
          );
          const available = orderItem.quantity - delivered;

          if (available <= 0) {
            throw new Error("Este producto ya fue entregado en su totalidad.");
          }

          if (quantity > available) {
            throw new Error(`Solo faltan ${available} por entregar.`);
          }

          totalDelivered = delivered;
          canDeliver = available;

          const deliveredAt = new Date();
          const deliveryLog = await tx.deliveryLog.create({
            data: {
              orderItemId,
              waiterId,
              quantityDelivered: quantity,
              deliveredAt,
            },
          });
          deliveryLogId = deliveryLog.id;

          const firstTicket = orderItem.order.tickets[0] ?? null;
          deliveryContext = {
            ticketId: firstTicket?.id ?? null,
            ticketCode: firstTicket?.code ?? orderItem.order.code,
            clientName: firstTicket?.ownerName || orderItem.order.buyerName,
            zoneName: orderItem.zone?.name || "General",
            orderCode: orderItem.order.code,
            eventTitle: orderItem.order.event.title,
            productName:
              orderItem.product?.customName?.trim() ||
              orderItem.product?.catalogItem?.name ||
              "Producto",
            itemQuantity: orderItem.quantity,
            unitPrice: Number(orderItem.unitPrice),
            deliveredAt,
            previousDelivered: delivered,
          };

          // Mantener sincronizado el contador denormalizado del ítem.
          await tx.orderItem.update({
            where: { id: orderItemId },
            data: { deliveredQuantity: delivered + quantity },
          });
        },
        { isolationLevel: "Serializable" }
      );

    try {
      await runDelivery();
    } catch (e: unknown) {
      // P2034 = conflicto de serialización: reintentamos una vez.
      if ((e as { code?: string })?.code === "P2034") {
        await runDelivery();
      } else {
        throw e;
      }
    }

    // 3. AuditLog forense (entrega de producto por mozo)
    try {
      await prisma.auditLog.create({
        data: {
          actorId: waiterId,
          action: "DELIVER_PRODUCT",
          entity: "OrderItem",
          entityId: orderItemId,
          before: { deliveredQuantity: totalDelivered, pendingQuantity: canDeliver },
          after: {
            deliveredQuantity: totalDelivered + quantity,
            pendingQuantity: canDeliver - quantity,
            deliveryLogId,
          },
          ipAddress,
          userAgent,
        },
      });
    } catch (auditErr) {
      console.error("[mozos] AuditLog falló (no crítico):", auditErr);
    }

    // 4. Réplica a Google Sheets (CONSUMOS + AUDITORÍA + ESCANEOS) con la
    //    fecha real de entrega y el nombre real del mozo.
    if (deliveryContext) {
      const context = deliveryContext as DeliveryContext;
      const newDelivered = context.previousDelivered + quantity;
      const pendingAfterDelivery = Math.max(
        context.itemQuantity - newDelivered,
        0
      );

      // Cada entrega queda también en la pestaña ESCANEOS con el detalle de
      // consumos entregados, para que gerencia lo vea en tiempo real.
      try {
        await recordScanLog({
          ticketId: context.ticketId,
          scannedById: waiterId,
          result: "DELIVERED",
          rawPayload: `DELIVERY:${orderItemId}`,
          ticketCode: context.ticketCode,
          eventTitle: context.eventTitle,
          zoneName: context.zoneName,
          scanType: "WAITER",
          clientName: context.clientName,
          itemsSummary: `${context.productName}: ${newDelivered}/${context.itemQuantity} entregado · +${quantity} en esta entrega · Pendiente: ${pendingAfterDelivery}`,
          productName: context.productName,
          quantityDelivered: quantity,
          quantityPending: pendingAfterDelivery,
          ipAddress,
          userAgent,
        });
      } catch (scanLogErr) {
        console.error("[mozos] ScanLog de entrega falló (no crítico):", scanLogErr);
      }

      await runAfterResponse(async () => {
        try {
          const actorName = await resolveActorName(waiterId, "Mozo");

          await syncConsumo({
            orden: context.orderCode,
            evento: context.eventTitle,
            producto: context.productName,
            cantidad: context.itemQuantity,
            precio: context.unitPrice,
            estadoEntrega:
              newDelivered >= context.itemQuantity ? "ENTREGADO" : "PENDIENTE",
            fechaEntrega: formatPeruTs(context.deliveredAt),
          });

          await syncAuditoria({
            entityId: orderItemId,
            accion: "DELIVER_PRODUCT",
            entidad: "OrderItem",
            actor: actorName,
            valorAnterior: {
              deliveredQuantity: context.previousDelivered,
              pendingQuantity: context.itemQuantity - context.previousDelivered,
            },
            valorNuevo: {
              deliveredQuantity: newDelivered,
              pendingQuantity: Math.max(
                context.itemQuantity - newDelivered,
                0
              ),
              deliveredAt: formatPeruTs(context.deliveredAt),
              deliveryLogId,
              product: context.productName,
              orderCode: context.orderCode,
            },
            fechaHora: formatPeruTs(context.deliveredAt),
            ip: ipAddress,
            resultado: "OK",
          });
        } catch (sheetErr) {
          console.error(
            "[mozos] Error sincronizando entrega con Sheets:",
            (sheetErr as Error)?.message || sheetErr
          );
        }
      });
    }

    revalidatePath("/mozos");
    return { success: true, message: "Entrega registrada correctamente." };
  } catch (error: any) {
    return { success: false, message: error.message || "Error al registrar entrega." };
  }
}
