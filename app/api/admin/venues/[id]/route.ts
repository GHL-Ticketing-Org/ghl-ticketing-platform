// app/api/admin/venues/[id]/route.ts
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { revalidatePath } from "next/cache";
import { auth } from "@/auth";
import { AuthorizationError, requireRole } from "@/lib/auth-guard";
import {
  duplicateVenueMessage,
  findVenueByName,
  normalizeVenueName,
  parseKeptImages,
  uploadVenueImages,
  venueNameKey,
} from "@/lib/venues";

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

// GET por id: lo usa el modal de edición bajo demanda (con todas sus
// imágenes), para no enviar URLs de más en el listado de la tabla.
export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const denied = await guardSuperadmin();
  if (denied) return denied;

  const { id } = await params;

  const venue = await prisma.venue.findUnique({
    where: { id },
    select: {
      id: true,
      name: true,
      capacity: true,
      description: true,
      isActive: true,
      referenceImages: true,
      _count: { select: { events: true } },
    },
  });

  if (!venue) {
    return NextResponse.json(
      { error: "El espacio ya no existe." },
      { status: 404 }
    );
  }

  return NextResponse.json(venue);
}

export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const denied = await guardSuperadmin();
  if (denied) return denied;

  const { id } = await params;

  try {
    const current = await prisma.venue.findUnique({ where: { id } });
    if (!current) {
      return NextResponse.json(
        { error: "El espacio ya no existe." },
        { status: 404 }
      );
    }

    const formData = await req.formData();
    const name = normalizeVenueName(String(formData.get("name") ?? ""));
    const capacity = Number(formData.get("capacity"));
    const description = String(formData.get("description") ?? "").trim();
    const images = formData.getAll("images") as File[];

    if (!name || !Number.isInteger(capacity) || capacity <= 0) {
      return NextResponse.json(
        { error: "Nombre y capacidad (mayor a 0) son obligatorios." },
        { status: 400 }
      );
    }

    // Solo validamos unicidad si el nombre realmente cambió. Así un
    // duplicado histórico puede editar su capacidad/descripción sin bloquearse.
    const nameChanged = venueNameKey(name) !== venueNameKey(current.name);
    const duplicate = nameChanged ? await findVenueByName(name, id) : null;
    if (duplicate) {
      return NextResponse.json(
        { error: duplicateVenueMessage(duplicate.name) },
        { status: 409 }
      );
    }

    // Imágenes que el admin conserva + las nuevas que acaba de subir.
    const keptImages = parseKeptImages(formData.get("keepImages"));
    const newImages = await uploadVenueImages(images);

    // Un checkbox desmarcado no viaja en FormData: la ausencia del campo
    // significa "inactivo" en el formulario de edición.
    const isActive = formData.get("isActive") === "true";

    const venue = await prisma.venue.update({
      where: { id },
      data: {
        name,
        capacity,
        description: description || null,
        referenceImages: [...keptImages, ...newImages],
        isActive,
      },
    });

    revalidatePath("/admin/espacios");
    return NextResponse.json({ success: true, venue });
  } catch (error: unknown) {
    console.error("Error actualizando espacio:", error);
    return NextResponse.json(
      {
        error:
          (error as Error)?.message ||
          "Error inesperado al actualizar el espacio.",
      },
      { status: 500 }
    );
  }
}

export async function DELETE(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const denied = await guardSuperadmin();
  if (denied) return denied;

  const { id } = await params;

  try {
    // Desvinculamos los eventos y eliminamos el espacio en una sola
    // transacción: los eventos quedan con venueId = NULL (sin espacio).
    const unlinkedEvents = await prisma.$transaction(async (tx) => {
      const venue = await tx.venue.findUnique({
        where: { id },
        select: { id: true },
      });

      if (!venue) return null;

      const result = await tx.event.updateMany({
        where: { venueId: id },
        data: { venueId: null },
      });

      await tx.venue.delete({ where: { id } });

      return result.count;
    });

    if (unlinkedEvents === null) {
      return NextResponse.json(
        { error: "El espacio ya no existe." },
        { status: 404 }
      );
    }

    revalidatePath("/admin/espacios");
    revalidatePath("/admin/eventos");
    return NextResponse.json({ success: true, unlinkedEvents });
  } catch (error: unknown) {
    console.error("Error eliminando espacio:", error);
    return NextResponse.json(
      { error: "Error inesperado al eliminar el espacio." },
      { status: 500 }
    );
  }
}
