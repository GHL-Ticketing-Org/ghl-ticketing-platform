// app/actions/order.ts
// ============================================================
// CREACIÓN DE ORDEN (Checkout público)
//
// NOTA: La función confirmOrderPayment que existía aquí fue
// ELIMINADA. El único punto de verdad para confirmar pagos es:
//   → app/actions/confirm.ts :: confirmPayment()
//
// CAMBIOS PENDIENTES (Hallazgo 3):
// La función createOrder también incrementa soldCount antes
// de que el pago se confirme. Esta función queda como legado
// del flujo coordinador (venta directa) y se mantiene
// diferenciada del checkout público (api/checkout/route.ts).
//
// + cancelOrder: anula una orden PAID, devuelve stock a la zona,
//   cancela tickets y registra AuditLog forense.
// ============================================================

"use server";

import { prisma } from "@/lib/prisma";
import { sanitizeText, EMAIL_REGEX, PHONE_REGEX, DOCUMENT_REGEX } from "@/lib/utils";
import {
  formatOrderCode,
  getEventYear,
  resolveEventPrefix,
} from "@/lib/codes";
import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/auth-guard";
import { headers } from "next/headers";
import { getLimaDate, getPeruDate } from "@/lib/dates";

export interface CreateOrderInput {
  eventId: string;
  buyer: {
    name: string;
    email: string;
    phone: string;
    documentId: string;
    birthYear?: number;
  };
  items: {
    zoneId?: string;
    productId?: string;
    quantity: number;
    unitPrice: number;
  }[];
}

// ==========================================
// CREAR ORDEN (Checkout de coordinador)
// ==========================================
export async function createOrder(input: CreateOrderInput) {
  // SEGURIDAD: esta acción crea órdenes y ya no es un checkout público.
  // El checkout público vive en /api/checkout con precios de servidor.
  await requireRole("COORDINATOR", "SUPERADMIN");

  const buyer = {
    name: sanitizeText(input?.buyer?.name, 80),
    email: String(input?.buyer?.email ?? "").trim().toLowerCase(),
    phone: sanitizeText(input?.buyer?.phone, 20),
    documentId: sanitizeText(input?.buyer?.documentId, 20),
    birthYear: input?.buyer?.birthYear,
  };

  if (
    buyer.name.length < 2 ||
    !EMAIL_REGEX.test(buyer.email) ||
    !PHONE_REGEX.test(buyer.phone) ||
    (buyer.documentId && !DOCUMENT_REGEX.test(buyer.documentId)) ||
    !Array.isArray(input?.items) ||
    input.items.length === 0
  ) {
    return { success: false, error: "Datos del comprador o ítems inválidos." };
  }

  try {
    const event = await prisma.event.findUnique({
      where: { id: input.eventId },
      include: { zones: true, products: true },
    });

    if (!event || event.status !== "PUBLISHED") {
      return { success: false, error: "El evento no está disponible." };
    }

    // SEGURIDAD: los precios se resuelven SIEMPRE en el servidor.
    // Nunca se confía en el unitPrice enviado por el cliente.
    const resolvedItems: {
      zoneId?: string;
      productId?: string;
      quantity: number;
      unitPrice: number;
      subtotal: number;
    }[] = [];

    for (const item of input.items) {
      if (
        !Number.isInteger(item.quantity) ||
        item.quantity <= 0 ||
        item.quantity > 50
      ) {
        return { success: false, error: "Cantidad de ítems inválida." };
      }

      let unitPrice: number;

      if (item.zoneId) {
        const zone = event.zones.find((z) => z.id === item.zoneId);
        if (!zone) return { success: false, error: "Zona no encontrada." };
        const presaleActive =
          !!zone.presalePrice &&
          !!zone.presaleEndsAt &&
          new Date() < new Date(zone.presaleEndsAt);
        unitPrice = Number(presaleActive ? zone.presalePrice : zone.price);
      } else if (item.productId) {
        const product = event.products.find((p) => p.id === item.productId);
        if (!product || !product.isActive) {
          return { success: false, error: "Producto no disponible." };
        }
        unitPrice = Number(product.customPrice);
      } else {
        return { success: false, error: "Ítem inválido." };
      }

      resolvedItems.push({
        zoneId: item.zoneId,
        productId: item.productId,
        quantity: item.quantity,
        unitPrice,
        subtotal: unitPrice * item.quantity,
      });
    }

    const subtotal = resolvedItems.reduce((sum, item) => sum + item.subtotal, 0);
    const total = subtotal;

    let user = await prisma.user.findUnique({
      where: { email: buyer.email },
    });

    if (!user) {
      const consumerRole = await prisma.role.findUnique({
        where: { name: "CONSUMER" },
      });

      if (!consumerRole) {
        return { success: false, error: "El rol CONSUMER no está configurado." };
      }

      user = await prisma.user.create({
        data: {
          email: buyer.email,
          name: buyer.name,
          phone: buyer.phone,
          documentId: buyer.documentId || null,
          birthYear: buyer.birthYear,
          roleId: consumerRole.id,
        },
      });
    }

    const eventPrefix = resolveEventPrefix(event.prefix, event.slug);
    const eventYear = getEventYear(event.startsAt);

    const result = await prisma.$transaction(async (tx) => {
      // Correlativo independiente por evento, serializado para evitar
      // colisiones si dos ventas directas ocurren al mismo tiempo.
      await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext(${event.id}))::text AS lock`;

      const orderCodePrefix = `ORD-${eventPrefix}-${eventYear}-`;
      const lastOrder = await tx.order.findFirst({
        where: { eventId: event.id, code: { startsWith: orderCodePrefix } },
        orderBy: { code: "desc" },
        select: { code: true },
      });
      const orderSequenceBase = lastOrder
        ? Number(lastOrder.code.slice(orderCodePrefix.length)) || 0
        : 0;
      const orderCode = formatOrderCode(
        eventPrefix,
        eventYear,
        orderSequenceBase + 1
      );

      const order = await tx.order.create({
        data: {
          code: orderCode,
          eventId: event.id,
          userId: user.id,
          status: "PENDING",
          subtotal,
          tax: 0,
          total,
          buyerName: buyer.name,
          buyerEmail: buyer.email,
          buyerPhone: buyer.phone,
          buyerDocument: buyer.documentId || null,
          expiresAt: new Date(Date.now() + 1000 * 60 * 60 * 24),
        },
      });

      for (const item of resolvedItems) {
        await tx.orderItem.create({
          data: {
            orderId: order.id,
            type: item.zoneId ? "TICKET" : "PRODUCT",
            zoneId: item.zoneId,
            productId: item.productId,
            quantity: item.quantity,
            unitPrice: item.unitPrice,
            subtotal: item.subtotal,
          },
        });

        if (item.zoneId) {
          const zone = event.zones.find((z) => z.id === item.zoneId);
          if (!zone) throw new Error("Zona no encontrada");

          if (zone.soldCount + item.quantity > zone.capacity) {
            throw new Error(`Aforo insuficiente en la zona ${zone.name}`);
          }

          await tx.eventZone.update({
            where: { id: zone.id },
            data: { soldCount: { increment: item.quantity } },
          });
        }
      }

      return order;
    });

    revalidatePath("/");
    return { success: true, orderCode: result.code, orderId: result.id };
  } catch (error: any) {
    console.error("Error al crear la orden:", error);
    return { success: false, error: error.message || "Error interno al procesar la compra." };
  }
}

// ==========================================
// CANCELAR / REEMBOLSAR ORDEN
// Solo COORDINATOR y SUPERADMIN pueden cancelar órdenes ya pagadas.
// Efecto: status → REFUNDED, tickets → CANCELLED, stock devuelto a la zona.
// ==========================================
export async function cancelOrder(orderId: string, reason?: string) {
  try {
    const { userId: actorId } = await requireRole("COORDINATOR", "SUPERADMIN");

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

    // 1. Cargar la orden con sus items y tickets
    const order = await prisma.order.findUnique({
      where: { id: orderId },
      include: {
        items: true,
        tickets: true,
      },
    });

    if (!order) {
      return { success: false, error: "Orden no encontrada." };
    }

    const cancelableStatuses = [
      "PENDING",
      "AWAITING_CONFIRMATION",
      "PENDING_BALANCE",
      "PAID",
    ];
    if (!cancelableStatuses.includes(order.status)) {
      return {
        success: false,
        error: `La orden ya está en estado ${order.status} y no puede cancelarse.`,
      };
    }

    const previousStatus = order.status;
    // Si ya hubo dinero cobrado (total o adelanto), corresponde reembolso.
    const isRefund = previousStatus === "PAID" || previousStatus === "PENDING_BALANCE";
    const refundedAt = getPeruDate();

    // 2. Transacción atómica: cancelar orden, tickets y devolver stock
    await prisma.$transaction(async (tx) => {
      // 2a. Actualizar estado de la orden
      await tx.order.update({
        where: { id: orderId },
        data: {
          status: isRefund ? "REFUNDED" : "CANCELLED",
          refundedAt: isRefund ? refundedAt : null,
          notes: reason
            ? `${order.notes ? order.notes + "\n" : ""}[CANCELADO ${getLimaDate(refundedAt)}]: ${reason}`
            : order.notes,
        },
      });

      // 2b. Cancelar todos los tickets activos de esta orden
      await tx.ticket.updateMany({
        where: { orderId, status: { in: ["VALID", "USED"] } },
        data: { status: "CANCELLED" },
      });

      // 2c. Devolver stock a cada zona afectada
      for (const item of order.items) {
        if (item.type === "TICKET" && item.zoneId) {
          await tx.eventZone.update({
            where: { id: item.zoneId },
            data: { soldCount: { decrement: item.quantity } },
          });
        }
      }
    });

    // 3. AuditLog forense
    try {
      await prisma.auditLog.create({
        data: {
          actorId,
          action: isRefund ? "REFUND_ORDER" : "CANCEL_ORDER",
          entity: "Order",
          entityId: orderId,
          before: {
            status: previousStatus,
            total: order.total,
            buyerEmail: order.buyerEmail,
          },
          after: {
            status: isRefund ? "REFUNDED" : "CANCELLED",
            refundedAt: getLimaDate(refundedAt),
            reason: reason ?? null,
            ticketsCancelled: order.tickets.length,
          },
          ipAddress,
          userAgent,
        },
      });
    } catch (auditErr) {
      console.error("[cancelOrder] AuditLog falló (no crítico):", auditErr);
    }

    revalidatePath(`/admin/ordenes/${order.code}`);
    revalidatePath(`/coordinador/ordenes/${order.code}`);
    revalidatePath("/admin");
    revalidatePath("/coordinador");

    return {
      success: true,
      newStatus: isRefund ? "REFUNDED" : "CANCELLED",
    };
  } catch (error: any) {
    console.error("[cancelOrder] Error:", error);
    return { success: false, error: error.message || "Error al cancelar la orden." };
  }
}
