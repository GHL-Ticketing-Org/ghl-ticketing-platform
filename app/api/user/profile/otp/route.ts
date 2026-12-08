// app/api/user/profile/otp/route.ts
// ============================================================
// SOLICITUD DE OTP PARA CAMBIOS DE PERFIL
// - profile: código al correo actual (nombre / DNI)
// - email:   código al correo NUEVO
// - password: código al correo actual
// - phone:   código al correo actual; el número nuevo se guarda al verificar
// ============================================================

import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import {
  isValidPassword,
  PASSWORD_ERROR_MESSAGE,
  sanitizeText,
} from "@/lib/utils";
import {
  isValidPhoneNumber,
  normalizePhoneNumber,
} from "@/lib/phone";
import {
  generateOtpCode,
  hashOtpCode,
  sendProfileOtpEmail,
  signProfileOtp,
  type ProfileOtpPurpose,
} from "@/lib/profile-otp";

export const dynamic = "force-dynamic";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const DOCUMENT_RE = /^[A-Za-z0-9-]{5,20}$/;

export async function POST(request: Request) {
  try {
    const rawBody = await request.json().catch(() => null);
    const body =
      rawBody && typeof rawBody === "object"
        ? (rawBody as Record<string, unknown>)
        : null;

    // Diagnóstico: NO logueamos contraseñas ni correos completos.
    console.log("[profile][OTP] Petición recibida:", {
      purpose: body?.purpose,
      newPhone: body?.newPhone,
      newPhoneType: typeof body?.newPhone,
      hasNewEmail: typeof body?.newEmail === "string",
      hasNewPassword: typeof body?.newPassword === "string",
    });

    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "No autenticado" }, { status: 401 });
    }

    const purpose = body?.purpose as ProfileOtpPurpose | undefined;

    if (
      !purpose ||
      !["profile", "email", "password", "phone"].includes(purpose)
    ) {
      return NextResponse.json({ error: "Solicitud inválida." }, { status: 400 });
    }

    const user = await prisma.user.findUnique({
      where: { id: session.user.id },
      select: {
        id: true,
        name: true,
        email: true,
        phone: true,
        documentId: true,
      },
    });

    if (!user) {
      return NextResponse.json({ error: "Usuario no encontrado." }, { status: 404 });
    }

    let targetEmail = user.email;
    let payload: {
      name?: string;
      documentId?: string;
      newEmail?: string;
      newPhone?: string;
    } = {};

    if (purpose === "profile") {
      const name = sanitizeText(body?.name, 80);
      const documentId = String(body?.documentId ?? "").trim();

      if (name.length < 2 || name.length > 80) {
        return NextResponse.json(
          { error: "El nombre debe tener entre 2 y 80 caracteres." },
          { status: 400 }
        );
      }

      if (!DOCUMENT_RE.test(documentId)) {
        return NextResponse.json(
          { error: "Ingresa un DNI o pasaporte válido (5 a 20 caracteres)." },
          { status: 400 }
        );
      }

      if (name === (user.name ?? "").trim() && documentId === (user.documentId ?? "").trim()) {
        return NextResponse.json(
          { error: "No hay cambios pendientes en tus datos." },
          { status: 400 }
        );
      }

      payload = { name, documentId };
    }

    if (purpose === "email") {
      const newEmail = String(body?.newEmail ?? "").trim().toLowerCase();

      if (!EMAIL_RE.test(newEmail)) {
        return NextResponse.json(
          { error: "Ingresa un correo electrónico válido." },
          { status: 400 }
        );
      }

      if (newEmail === user.email.toLowerCase()) {
        return NextResponse.json(
          { error: "El nuevo correo debe ser distinto al actual." },
          { status: 400 }
        );
      }

      const taken = await prisma.user.findFirst({
        where: {
          email: { equals: newEmail, mode: "insensitive" },
          id: { not: user.id },
        },
        select: { id: true },
      });

      if (taken) {
        return NextResponse.json(
          { error: "Ese correo ya está registrado en otra cuenta." },
          { status: 409 }
        );
      }

      targetEmail = newEmail;
      payload = { newEmail };
    }

    if (purpose === "password") {
      const newPassword = String(body?.newPassword ?? "");

      if (!isValidPassword(newPassword)) {
        return NextResponse.json({ error: PASSWORD_ERROR_MESSAGE }, { status: 400 });
      }

      if (!user.email) {
        return NextResponse.json(
          { error: "Tu cuenta no tiene un correo registrado." },
          { status: 400 }
        );
      }
    }

    if (purpose === "phone") {
      const rawNewPhone =
        body?.newPhone ??
        body?.phone ??
        body?.whatsappPhone ??
        body?.whatsapp;
      const newPhone = normalizePhoneNumber(rawNewPhone);

      console.log("[profile][OTP] Teléfono normalizado:", {
        raw: rawNewPhone,
        normalized: newPhone,
        valid: isValidPhoneNumber(newPhone),
      });

      if (!newPhone) {
        return NextResponse.json(
          { error: "Ingresa el nuevo número de WhatsApp." },
          { status: 400 }
        );
      }

      if (!isValidPhoneNumber(newPhone)) {
        return NextResponse.json(
          { error: "Ingresa un número de WhatsApp válido (ej. 987 654 321)." },
          { status: 400 }
        );
      }

      if (newPhone === normalizePhoneNumber(user.phone)) {
        return NextResponse.json(
          { error: "El nuevo número debe ser distinto al actual." },
          { status: 400 }
        );
      }

      if (!user.email) {
        return NextResponse.json(
          { error: "Tu cuenta no tiene un correo registrado." },
          { status: 400 }
        );
      }

      // El código va al correo actual de la cuenta; el número nuevo
      // solo se guarda cuando el cliente ingresa el código correcto.
      payload = { newPhone };
    }

    const code = generateOtpCode();
    const otpToken = await signProfileOtp({
      userId: user.id,
      purpose,
      targetEmail,
      codeHash: hashOtpCode(code),
      ...payload,
    });

    try {
      await sendProfileOtpEmail({
        to: targetEmail,
        name: user.name || "Cliente",
        code,
        purpose,
      });
    } catch (mailError: any) {
      console.error(
        `[profile][OTP] Error enviando correo a ${targetEmail}:`,
        mailError?.message
      );
    }

    if (process.env.NODE_ENV !== "production") {
      console.log(`[profile][OTP] Código ${code} para ${targetEmail} (${purpose})`);
    }

    return NextResponse.json({
      success: true,
      otpToken,
      destination: targetEmail,
      // Solo en desarrollo para poder probar sin correo real.
      devCode: process.env.NODE_ENV !== "production" ? code : undefined,
    });
  } catch (error: any) {
    console.error("[profile][OTP] Error inesperado:", error);
    return NextResponse.json(
      { error: "No pudimos procesar la solicitud. Intenta de nuevo." },
      { status: 500 }
    );
  }
}
