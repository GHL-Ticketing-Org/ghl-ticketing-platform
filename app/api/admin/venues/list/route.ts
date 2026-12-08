import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { auth } from "@/auth";
import { AuthorizationError, requireRole } from "@/lib/auth-guard";

export async function GET() {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: "No autenticado." }, { status: 401 });
  }

  try {
    await requireRole("SUPERADMIN", "COORDINATOR");
  } catch (error) {
    if (error instanceof AuthorizationError) {
      return NextResponse.json(
        { error: "No autorizado. Se requiere rol SUPERADMIN o COORDINATOR." },
        { status: 403 }
      );
    }
    throw error;
  }

  // Selector de eventos: solo lo que se pinta en el <select>.
  const venues = await prisma.venue.findMany({
    where: { isActive: true },
    select: { id: true, name: true, capacity: true },
    orderBy: { name: "asc" },
  });

  return NextResponse.json(venues);
}
