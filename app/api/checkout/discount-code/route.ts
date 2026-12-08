// app/api/checkout/discount-code/route.ts
// ============================================================
// VALIDACIÓN PÚBLICA DEL CÓDIGO DE DESCUENTO
// El código real nunca se envía al navegador: solo se responde
// si coincide y qué descuento ofrece. El total final siempre se
// recalcula en /api/checkout al crear la orden.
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
      select: {
        discountCode: true,
        hasPublicDiscountCode: true,
        discountType: true,
        discountValue: true,
        discountAppliesTo: true,
      },
    });

    if (!event) {
      return NextResponse.json(
        { valid: false, error: "Evento no encontrado." },
        { status: 404 }
      );
    }

    if (
      !event.hasPublicDiscountCode ||
      !event.discountCode ||
      !event.discountType ||
      event.discountValue === null
    ) {
      return NextResponse.json(
        {
          valid: false,
          error: "Este evento no cuenta con código de descuento.",
        },
        { status: 200 }
      );
    }

    const matches =
      event.discountCode.trim().toUpperCase() === code.toUpperCase();

    return NextResponse.json(
      matches
        ? {
            valid: true,
            discountType: event.discountType,
            discountValue: Number(event.discountValue),
            discountAppliesTo: event.discountAppliesTo,
          }
        : { valid: false, error: "Código de descuento inválido." },
      { status: 200 }
    );
  } catch {
    return NextResponse.json(
      {
        valid: false,
        error: "No se pudo validar el descuento. Intenta de nuevo.",
      },
      { status: 500 }
    );
  }
}
