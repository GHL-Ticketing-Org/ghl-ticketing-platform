// app/api/admin/events/products/route.ts
// ============================================================
// QUITAR UN PRODUCTO DE UN EVENTO
// · No elimina el producto del catálogo global.
// · Desactiva la relación EventProduct del evento indicado.
// ============================================================

import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { auth } from "@/auth";
import { AuthorizationError, requireRole } from "@/lib/auth-guard";

async function guardSuperadmin() {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: "No autenticado." }, { status: 401 });
  }

  try {
    await requireRole("SUPERADMIN");
  } catch (error) {
    if (error instanceof AuthorizationError) {
      return NextResponse.json(
        { error: "No autorizado. Se requiere rol SUPERADMIN." },
        { status: 403 }
      );
    }
    throw error;
  }

  return null;
}

export async function DELETE(req: Request) {
  const denied = await guardSuperadmin();
  if (denied) return denied;

  try {
    const body = await req.json().catch(() => null);
    const eventId = String(body?.eventId ?? "");
    const catalogItemId = String(body?.catalogItemId ?? "");

    if (!eventId || !catalogItemId) {
      return NextResponse.json(
        { error: "Falta el evento o el producto a quitar." },
        { status: 400 }
      );
    }

    const event = await prisma.event.findUnique({
      where: { id: eventId },
      select: { slug: true },
    });

    if (!event) {
      return NextResponse.json(
        { error: "El evento ya no existe." },
        { status: 404 }
      );
    }

    // Soft-delete: conserva la relación para el historial de órdenes.
    const result = await prisma.eventProduct.updateMany({
      where: { eventId, catalogItemId, isActive: true },
      data: { isActive: false },
    });

    revalidatePath("/admin/eventos");
    revalidatePath(`/admin/eventos/${eventId}`);
    revalidatePath("/eventos");
    revalidatePath(`/eventos/${event.slug}`);
    revalidatePath("/eventos/[slug]", "page");
    revalidatePath("/");

    return NextResponse.json({
      success: true,
      deactivated: result.count,
    });
  } catch (error) {
    console.error("Error quitando producto del evento:", error);
    return NextResponse.json(
      { error: "No se pudo quitar el producto del evento." },
      { status: 500 }
    );
  }
}
