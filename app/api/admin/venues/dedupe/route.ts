// app/api/admin/venues/dedupe/route.ts
// ============================================================
// LIMPIEZA DE ESPACIOS DUPLICADOS
// · Agrupa por nombre normalizado (sin mayúsculas ni espacios extra).
// · Conserva un espacio por grupo: el que tenga más eventos y, en empate,
//   el más antiguo.
// · Solo elimina duplicados SIN eventos; los que tienen eventos se reportan
//   para que el admin los reasigne primero.
// ============================================================

import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { auth } from "@/auth";
import { AuthorizationError, requireRole } from "@/lib/auth-guard";
import { venueNameKey } from "@/lib/venues";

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

export async function POST() {
  const denied = await guardSuperadmin();
  if (denied) return denied;

  try {
    const venues = await prisma.venue.findMany({
      select: {
        id: true,
        name: true,
        createdAt: true,
        _count: { select: { events: true } },
      },
      orderBy: { createdAt: "asc" },
    });

    const groups = new Map<string, typeof venues>();
    for (const venue of venues) {
      const key = venueNameKey(venue.name);
      const group = groups.get(key);
      if (group) group.push(venue);
      else groups.set(key, [venue]);
    }

    const removableIds: string[] = [];
    const blocked: Array<{ name: string; events: number }> = [];
    let duplicateGroups = 0;

    for (const group of groups.values()) {
      if (group.length < 2) continue;
      duplicateGroups += 1;

      // Keeper: el que concentra más eventos (para no perder asignaciones) y,
      // si hay empate, el más antiguo (el array ya viene ordenado por fecha).
      const keeper = [...group].sort(
        (a, b) => b._count.events - a._count.events
      )[0];

      for (const venue of group) {
        if (venue.id === keeper.id) continue;

        if (venue._count.events > 0) {
          blocked.push({ name: venue.name, events: venue._count.events });
        } else {
          removableIds.push(venue.id);
        }
      }
    }

    const result =
      removableIds.length > 0
        ? await prisma.venue.deleteMany({
            where: {
              id: { in: removableIds },
              // Salvaguarda: si alguien asignó un evento entre la lectura y
              // el borrado, la BD no deja eliminar ese espacio.
              events: { none: {} },
            },
          })
        : { count: 0 };

    revalidatePath("/admin/espacios");

    return NextResponse.json({
      success: true,
      removed: result.count,
      duplicateGroups,
      blocked,
    });
  } catch (error) {
    console.error("Error limpiando espacios duplicados:", error);
    return NextResponse.json(
      { error: "No se pudieron limpiar los duplicados. Intenta de nuevo." },
      { status: 500 }
    );
  }
}
