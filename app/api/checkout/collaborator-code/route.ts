// app/api/checkout/collaborator-code/route.ts
// ============================================================
// VALIDACIÓN PÚBLICA DEL CÓDIGO DE COLABORADOR
// El código del evento nunca se envía al navegador: solo se responde
// si el valor ingresado coincide (sin distinguir mayúsculas).
// ============================================================

import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export async function POST(req: Request) {
  try {
    const body = await req.json().catch(() => null);
    const eventId = String(body?.eventId ?? "").trim();
    const code = String(body?.code ?? "").trim();

    if (!eventId || !code) {
      return NextResponse.json(
        { valid: false, error: "Ingresa un código válido." },
        { status: 400 }
      );
    }

    const event = await prisma.event.findUnique({
      where: { id: eventId },
      select: { collaboratorCode: true, hasCollaboratorCode: true },
    });

    if (!event) {
      return NextResponse.json(
        { valid: false, error: "Evento no encontrado." },
        { status: 404 }
      );
    }

    if (!event.hasCollaboratorCode || !event.collaboratorCode) {
      return NextResponse.json(
        {
          valid: false,
          error: "Este evento no cuenta con precios de colaborador.",
        },
        { status: 200 }
      );
    }

    const matches =
      event.collaboratorCode.trim().toUpperCase() === code.toUpperCase();

    return NextResponse.json(
      matches
        ? { valid: true }
        : { valid: false, error: "Código de colaborador inválido." },
      { status: 200 }
    );
  } catch {
    return NextResponse.json(
      { valid: false, error: "No se pudo validar el código. Intenta de nuevo." },
      { status: 500 }
    );
  }
}
