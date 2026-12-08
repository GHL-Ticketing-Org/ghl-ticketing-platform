// app/api/ticket/[code]/qr/route.ts
// ============================================================
// PNG público del QR de un ticket (con logo en el centro).
//
// Se usa como <img src="...?k=token"> en los correos y como imagen
// adjunta en WhatsApp. El token `k` es el mismo enlace firmado que
// da acceso al ticket; sin token válido (o sesión autorizada) no se
// revela la imagen.
// ============================================================

import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { auth } from "@/auth";
import { isValidTicketAccessToken } from "@/lib/access-tokens";
import { generateTicketQrPng } from "@/lib/qr-image";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const revalidate = 0;
export const fetchCache = "force-no-store";

const STAFF_ROLES = new Set([
  "SUPERADMIN",
  "COORDINATOR",
  "SCANNER",
  "WAITER",
]);

const NO_STORE = {
  "Cache-Control": "private, no-store, no-cache, must-revalidate, max-age=0",
};

function unauthorized() {
  return NextResponse.json(
    { error: "Enlace de QR inválido o expirado." },
    { status: 401, headers: NO_STORE }
  );
}

export async function GET(
  request: Request,
  { params }: { params: Promise<{ code: string }> }
) {
  const { code } = await params;
  const accessToken = new URL(request.url).searchParams.get("k");

  const session = await auth();
  const isStaff = !!session?.user && STAFF_ROLES.has(session.user.role);
  const hasValidLink = isValidTicketAccessToken(code, accessToken);

  // Sin sesión y sin token de enlace válido no se consulta la BD.
  if (!isStaff && !hasValidLink && !session?.user) {
    return unauthorized();
  }

  const ticket = await prisma.ticket.findUnique({
    where: { code },
    select: {
      code: true,
      qrPayload: true,
      order: { select: { userId: true, buyerEmail: true } },
    },
  });

  if (!ticket) {
    return NextResponse.json(
      { error: "Ticket no encontrado." },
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

  const png = await generateTicketQrPng(
    ticket.qrPayload,
    600,
    new URL("/images/logo-ghl.png", request.url).toString()
  );

  return new NextResponse(new Uint8Array(png), {
    status: 200,
    headers: {
      "Content-Type": "image/png",
      "Content-Length": String(png.length),
      "Content-Disposition": `inline; filename="QR-${ticket.code}.png"`,
      ...NO_STORE,
    },
  });
}
