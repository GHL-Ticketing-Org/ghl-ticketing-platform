// app/api/admin/events/inventory/route.ts
// ============================================================
// AÑADIR MÁS STOCK (REPOSICIÓN MANUAL DE KERMÉS / INVENTARIO)
//
// POST { eventId, targetType: "CATEGORY" | "PRODUCT", category?, productId?,
//        catalogItemId?, addedStock }
//  + Solo SUPERADMIN.
//  + Suma stock al ítem o a la categoría/estación indicada.
//  + Registra la acción en InventoryLog y AuditLog con fecha/hora exacta.
//  + Reactiva el evento a PUBLISHED cuando corresponde.
// ============================================================

import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { auth } from "@/auth";
import { AuthorizationError, requireRole } from "@/lib/auth-guard";
import { prisma } from "@/lib/prisma";
import { formatPeruTs, syncAuditoria, syncEvento } from "@/lib/google-sheets";
import { resolveActorName } from "@/lib/audit-actor";
import { runAfterResponse } from "@/lib/after-response";

export const dynamic = "force-dynamic";

const MAX_STOCK_INCREASE = 100_000;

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
    const targetType = String(body?.targetType ?? "").toUpperCase();
    const parsedStock = Number(body?.addedStock);

    if (!eventId) {
      return NextResponse.json(
        { error: "Falta el ID del evento." },
        { status: 400 }
      );
    }

    if (targetType !== "CATEGORY" && targetType !== "PRODUCT") {
      return NextResponse.json(
        { error: "Tipo de inventario inválido." },
        { status: 400 }
      );
    }

    if (!Number.isFinite(parsedStock) || parsedStock <= 0) {
      return NextResponse.json(
        { error: "La cantidad de stock debe ser un número mayor a 0." },
        { status: 400 }
      );
    }

    const addedStock = Math.trunc(parsedStock);
    if (addedStock > MAX_STOCK_INCREASE) {
      return NextResponse.json(
        {
          error: `No puedes añadir más de ${MAX_STOCK_INCREASE.toLocaleString(
            "es-PE"
          )} unidades en una sola operación.`,
        },
        { status: 400 }
      );
    }

    const event = await prisma.event.findUnique({ where: { id: eventId } });
    if (!event) {
      return NextResponse.json(
        { error: "Evento no encontrado." },
        { status: 404 }
      );
    }

    const category =
      targetType === "CATEGORY" ? String(body?.category ?? "").trim() : "";
    const productId =
      targetType === "PRODUCT" ? String(body?.productId ?? "").trim() : "";
    const catalogItemId =
      targetType === "PRODUCT" ? String(body?.catalogItemId ?? "").trim() : "";

    if (targetType === "CATEGORY" && !category) {
      return NextResponse.json(
        { error: "Falta la categoría a reponer." },
        { status: 400 }
      );
    }

    if (targetType === "PRODUCT" && !productId && !catalogItemId) {
      return NextResponse.json(
        { error: "Falta el producto a reponer." },
        { status: 400 }
      );
    }

    const headers = req.headers;
    const ipAddress =
      headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
      headers.get("x-real-ip") ||
      "";
    const userAgent = headers.get("user-agent") || "";

    const result = await prisma.$transaction(async (tx) => {
      let newStock = 0;
      let previousStock: number | null = 0;
      let resolvedProductId: string | null = null;

      if (targetType === "CATEGORY") {
        const existingInventory = await tx.eventInventory.findUnique({
          where: {
            eventId_category: { eventId, category },
          },
          select: { stock: true },
        });
        previousStock = existingInventory?.stock ?? 0;

        const inventory = await tx.eventInventory.upsert({
          where: {
            eventId_category: { eventId, category },
          },
          create: {
            eventId,
            category,
            stock: addedStock,
          },
          update: {
            stock: { increment: addedStock },
          },
        });
        newStock = inventory.stock;
      } else {
        const product = productId
          ? await tx.eventProduct.findUnique({ where: { id: productId } })
          : await tx.eventProduct.findFirst({
              where: { eventId, catalogItemId, isActive: true },
            });

        if (!product || product.eventId !== eventId) {
          throw new Error("Producto no encontrado en este evento.");
        }

        resolvedProductId = product.id;
        previousStock = product.stock;
        const updatedProduct = await tx.eventProduct.update({
          where: { id: product.id },
          data: {
            // Si el producto era ilimitado (stock null) pasa a tener stock
            // contado a partir de la reposición.
            stock:
              product.stock === null
                ? addedStock
                : { increment: addedStock },
          },
        });
        newStock = updatedProduct.stock ?? addedStock;
      }

      // Si el evento estaba agotado y es un evento de kermés (entrada libre),
      // vuelve a estar a la venta al recuperar stock.
      const reactivated =
        event.status === "SOLD_OUT" && event.accessModel === "FREE_ENTRY";

      if (reactivated) {
        await tx.event.update({
          where: { id: eventId },
          data: { status: "PUBLISHED" },
        });
      }

      const loggedAt = new Date();
      const log = await tx.inventoryLog.create({
        data: {
          eventId,
          targetType,
          category: targetType === "CATEGORY" ? category : null,
          productId: resolvedProductId,
          catalogItemId: catalogItemId || null,
          addedStock,
          createdAt: loggedAt,
          createdAtLima: formatPeruTs(loggedAt),
          adminId,
        },
      });

      await tx.auditLog.create({
        data: {
          actorId: adminId,
          action: "EVENT_INVENTORY_INCREASED",
          entity: "Event",
          entityId: eventId,
          before: {
            status: event.status,
            targetType,
            category: targetType === "CATEGORY" ? category : null,
            productId: resolvedProductId,
            catalogItemId: catalogItemId || null,
          },
          after: {
            addedStock,
            newStock,
            status: reactivated ? "PUBLISHED" : event.status,
            inventoryLogId: log.id,
            inventoryLogCreatedAt: log.createdAt.toISOString(),
            inventoryLogCreatedAtLima: formatPeruTs(log.createdAt),
          },
          ipAddress: ipAddress || null,
          userAgent: userAgent || null,
        },
      });

      return { log, newStock, previousStock, reactivated };
    });

    revalidatePath("/admin/eventos");
    revalidatePath(`/admin/eventos/${eventId}`);
    revalidatePath("/eventos");
    revalidatePath(`/eventos/${event.slug}`);
    revalidatePath("/");

    await runAfterResponse(async () => {
      try {
        const actorName = await resolveActorName(adminId, "Admin");

        await syncEvento({
          id: event.id,
          titulo: event.title,
          tipo: event.type,
          modeloAcceso: event.accessModel,
          fechaInicio: formatPeruTs(event.startsAt),
          fechaFin: formatPeruTs(event.endsAt),
          aforo: event.maxCapacity,
          estado: result.reactivated ? "PUBLISHED" : event.status,
          requiereEscaneoSeguridad: event.requireSecurityScan,
        });

        await syncAuditoria({
          entityId: eventId,
          accion: "EVENT_INVENTORY_INCREASED",
          entidad: "Event",
          actor: actorName,
          valorAnterior: {
            status: event.status,
            targetType,
            category: targetType === "CATEGORY" ? category : null,
            productId: targetType === "PRODUCT" ? result.log.productId : null,
            stock: result.previousStock,
          },
          valorNuevo: {
            status: result.reactivated ? "PUBLISHED" : event.status,
            targetType,
            category: targetType === "CATEGORY" ? category : null,
            productId: targetType === "PRODUCT" ? result.log.productId : null,
            stock: result.newStock,
            addedStock,
            inventoryLogId: result.log.id,
          },
          fechaHora: formatPeruTs(new Date()),
          ip: ipAddress,
          resultado: "OK",
        });
      } catch (sheetError: any) {
        console.error(
          "[events/inventory] Error sincronizando la reposición con Sheets:",
          sheetError?.message || sheetError
        );
      }
    });

    return NextResponse.json({
      success: true,
      eventId,
      targetType,
      category: targetType === "CATEGORY" ? category : null,
      productId: result.log.productId,
      catalogItemId: catalogItemId || null,
      addedStock,
      newStock: result.newStock,
      reactivated: result.reactivated,
      status: result.reactivated ? "PUBLISHED" : event.status,
      logId: result.log.id,
      createdAt: result.log.createdAt.toISOString(),
      createdAtLima: formatPeruTs(result.log.createdAt),
    });
  } catch (error: any) {
    console.error("[events/inventory] Error añadiendo stock:", error);
    return NextResponse.json(
      {
        error:
          error?.message || "Error inesperado al añadir más stock.",
      },
      { status: 500 }
    );
  }
}
