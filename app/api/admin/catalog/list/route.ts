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

  const items = await prisma.catalogItem.findMany({ where: { isActive: true } });
  return NextResponse.json(items);
}
