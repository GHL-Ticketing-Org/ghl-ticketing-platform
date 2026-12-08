// app/api/admin/events/list/route.ts
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { auth } from "@/auth";
import { AuthorizationError, requireRole } from "@/lib/auth-guard";

export const dynamic = "force-dynamic";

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

  const events = await prisma.event.findMany({
    orderBy: { startsAt: "desc" },
    select: {
      id: true,
      slug: true,
      title: true,
      startsAt: true,
      endsAt: true,
      type: true,
      accessModel: true,
      maxCapacity: true,
      status: true,
      _count: {
        select: {
          orders: true,
          zones: true,
          products: true,
        },
      },
    },
  });
  return NextResponse.json(events);
}
