export const dynamic = "force-dynamic";
export const revalidate = 0;
export const fetchCache = "force-no-store";

import { prisma } from "@/lib/prisma";
import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { isValidTicketAccessToken } from "@/lib/access-tokens";
import { formatPeruDateShort, formatPeruTime } from "@/lib/dates";

const NO_STORE = {
  "Cache-Control": "no-store, no-cache, must-revalidate, max-age=0",
};

const STAFF_ROLES = new Set([
  "SUPERADMIN",
  "COORDINATOR",
  "SCANNER",
  "WAITER",
]);

export async function GET(
  request: Request,
  { params }: { params: Promise<{ code: string }> }
) {
  const { code } = await params;
  const accessToken = new URL(request.url).searchParams.get("k");

  const session = await auth();
  const isStaff = !!session?.user && STAFF_ROLES.has(session.user.role);
  const hasValidLink = isValidTicketAccessToken(code, accessToken);

  // Sin sesión y sin token de enlace válido: no se consulta ni se
  // revela si el ticket existe (evita enumeración de códigos).
  if (!isStaff && !hasValidLink && !session?.user) {
    return NextResponse.json(
      { error: "Inicia sesión para ver este ticket." },
      { status: 401, headers: NO_STORE }
    );
  }

  const ticket = await prisma.ticket.findUnique({
    where: { code },
    include: {
      zone: true,
      order: {
        include: {
          event: {
            include: {
              venue: true,
            },
          },
        },
      },
    },
  });

  if (!ticket) {
    return NextResponse.json(
      { error: "Ticket no encontrado" },
      { status: 404, headers: NO_STORE }
    );
  }

  if (!isStaff && !hasValidLink) {
    const sessionEmail = session?.user?.email?.toLowerCase();
    const ownsTicket =
      ticket.order.userId === session?.user?.id ||
      (!!sessionEmail &&
        ticket.order.buyerEmail?.toLowerCase() === sessionEmail);

    if (!ownsTicket) {
      return NextResponse.json(
        { error: "No tienes acceso a este ticket." },
        { status: 403, headers: NO_STORE }
      );
    }
  }

  return NextResponse.json(
    {
      code: ticket.code,
      orderCode: ticket.order.code,
      ownerName: ticket.ownerName,
      zoneName: ticket.zone.name,
      accessModel: ticket.order.event.accessModel,
      eventTitle: ticket.order.event.title,
      eventDate: formatPeruDateShort(ticket.order.event.startsAt),
      eventTime: formatPeruTime(ticket.order.event.startsAt),
      venueName: ticket.order.event.venue?.name || "GHL Lago Titicaca",
      eventImage:
        ticket.order.event.posterImage ||
        ticket.order.event.coverImage ||
        "/images/fondo-hotel.jpg",
      qrPayload: ticket.qrPayload,
      status: ticket.status,
    },
    {
      headers: {
        "Cache-Control": "no-store, no-cache, must-revalidate, max-age=0",
        "CDN-Control": "no-store",
      },
    }
  );
}
