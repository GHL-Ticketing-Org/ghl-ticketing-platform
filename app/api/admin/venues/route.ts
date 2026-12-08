// app/api/admin/venues/route.ts
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { revalidatePath } from "next/cache";
import { auth } from "@/auth";
import { AuthorizationError, requireRole } from "@/lib/auth-guard";
import {
  duplicateVenueMessage,
  findVenueByName,
  listVenuesForTable,
  normalizeVenueName,
  uploadVenueImages,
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

// GET: listado completo para la tabla de gestión (incluye inactivos y
// el número de eventos vinculados a cada espacio).
export async function GET() {
  const denied = await guardSuperadmin();
  if (denied) return denied;

  try {
    const venues = await listVenuesForTable();

    return NextResponse.json(venues);
  } catch (error) {
    console.error("Error listando espacios:", error);
    return NextResponse.json(
      { error: "No se pudieron cargar los espacios." },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  const denied = await guardSuperadmin();
  if (denied) return denied;

  try {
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

    // Unicidad por nombre, sin distinguir mayúsculas ni espacios extra.
    const duplicate = await findVenueByName(name);
    if (duplicate) {
      return NextResponse.json(
        { error: duplicateVenueMessage(duplicate.name) },
        { status: 409 }
      );
    }

    const imageUrls = await uploadVenueImages(images);

    const venue = await prisma.venue.create({
      data: {
        name,
        capacity,
        description: description || null,
        referenceImages: imageUrls,
      },
    });

    revalidatePath("/admin/espacios");
    return NextResponse.json({ success: true, venue });
  } catch (error: unknown) {
    console.error("Error API Venue:", error);
    return NextResponse.json(
      {
        error:
          (error as Error)?.message || "Error inesperado al crear el espacio.",
      },
      { status: 500 }
    );
  }
}
