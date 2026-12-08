// app/api/admin/logistics/route.ts
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { auth } from "@/auth";
import { AuthorizationError, requireRole } from "@/lib/auth-guard";

export async function GET(req: Request) {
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

  const { searchParams } = new URL(req.url);
  const eventId = searchParams.get("eventId");

  if (!eventId) {
    return NextResponse.json({ error: "Falta el ID del evento." }, { status: 400 });
  }

  try {
    const orders = await prisma.order.findMany({
      where: { eventId },
      include: {
        items: {
          include: {
            zone: true,
            product: { include: { catalogItem: true } },
            deliveryLogs: {
              include: {
                waiter: true,
              },
            },
          },
        },
        tickets: true, // <-- SOLO ESTO (sin el include de scannedBy)
      },
      // El último cliente que compró aparece primero.
      orderBy: [{ createdAt: "desc" }, { code: "desc" }],
    });

    // Resolver el nombre del usuario que escaneó cada ticket en un solo batch.
    const scannerIds = Array.from(
      new Set(
        orders
          .flatMap((order) => order.tickets.map((ticket) => ticket.scannedById))
          .filter((id): id is string => Boolean(id))
      )
    );

    const scanners =
      scannerIds.length > 0
        ? await prisma.user.findMany({
            where: { id: { in: scannerIds } },
            select: { id: true, name: true },
          })
        : [];

    const scannerNameById = new Map(
      scanners.map((scanner) => [scanner.id, scanner.name])
    );

    const ordersWithScanner = orders.map((order) => ({
      ...order,
      tickets: order.tickets.map((ticket) => ({
        ...ticket,
        scannedBy: ticket.scannedById
          ? {
              id: ticket.scannedById,
              name: scannerNameById.get(ticket.scannedById) ?? null,
            }
          : null,
      })),
    }));

    return NextResponse.json(ordersWithScanner);
  } catch (error: unknown) {
    return NextResponse.json(
      { error: (error as Error)?.message || "Error interno" },
      { status: 500 }
    );
  }
}
