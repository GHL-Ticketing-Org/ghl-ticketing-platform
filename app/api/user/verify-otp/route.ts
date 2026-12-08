// app/api/user/verify-otp/route.ts
// ============================================================
// VERIFICACIÓN DE OTP Y APLICACIÓN DE CAMBIOS DE PERFIL
// El token firmado contiene el propósito y los datos nuevos.
// Solo se aplican cuando el código coincide y el token pertenece
// al usuario autenticado.
// ============================================================

import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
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
  hashOtpCode,
  verifyProfileOtpToken,
  type ProfileOtpPurpose,
} from "@/lib/profile-otp";

export const dynamic = "force-dynamic";

const DOCUMENT_RE = /^[A-Za-z0-9-]{5,20}$/;

export async function POST(request: Request) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "No autenticado" }, { status: 401 });
    }

    const body = await request.json().catch(() => null);
    const otpToken = String(body?.otpToken ?? "");
    const code = String(body?.code ?? "").trim();
    const purpose = body?.purpose as ProfileOtpPurpose | undefined;

    if (
      !otpToken ||
      !["profile", "email", "password", "phone"].includes(purpose ?? "")
    ) {
      return NextResponse.json({ error: "Solicitud inválida." }, { status: 400 });
    }

    if (!/^\d{6}$/.test(code)) {
      return NextResponse.json(
        { error: "Ingresa el código de 6 dígitos." },
        { status: 400 }
      );
    }

    let payload;
    try {
      payload = await verifyProfileOtpToken(otpToken);
    } catch {
      return NextResponse.json(
        { error: "El código expiró o no es válido. Solicita uno nuevo." },
        { status: 400 }
      );
    }

    if (payload.userId !== session.user.id || payload.purpose !== purpose) {
      return NextResponse.json(
        { error: "El código no corresponde a esta cuenta." },
        { status: 403 }
      );
    }

    if (payload.codeHash !== hashOtpCode(code)) {
      return NextResponse.json({ error: "El código es incorrecto." }, { status: 400 });
    }

    if (purpose === "profile") {
      const name = sanitizeText(payload.name, 80);
      const documentId = String(payload.documentId ?? "").trim();

      if (name.length < 2 || name.length > 80 || !DOCUMENT_RE.test(documentId)) {
        return NextResponse.json({ error: "Datos inválidos." }, { status: 400 });
      }

      const updated = await prisma.user.update({
        where: { id: session.user.id },
        data: { name, documentId },
        select: { id: true, name: true, email: true, phone: true, documentId: true },
      });

      return NextResponse.json({ success: true, user: updated });
    }

    if (purpose === "email") {
      const newEmail = String(payload.newEmail ?? "").trim().toLowerCase();

      if (!newEmail || newEmail !== payload.targetEmail.toLowerCase()) {
        return NextResponse.json({ error: "Correo inválido." }, { status: 400 });
      }

      const taken = await prisma.user.findFirst({
        where: {
          email: { equals: newEmail, mode: "insensitive" },
          id: { not: session.user.id },
        },
        select: { id: true },
      });

      if (taken) {
        return NextResponse.json(
          { error: "Ese correo ya está registrado en otra cuenta." },
          { status: 409 }
        );
      }

      const updated = await prisma.user.update({
        where: { id: session.user.id },
        data: { email: newEmail, emailVerified: new Date() },
        select: { id: true, name: true, email: true, phone: true, documentId: true },
      });

      return NextResponse.json({ success: true, user: updated });
    }

    if (purpose === "phone") {
      const newPhone = normalizePhoneNumber(payload.newPhone);

      if (!isValidPhoneNumber(newPhone)) {
        return NextResponse.json(
          { error: "Número de WhatsApp inválido." },
          { status: 400 }
        );
      }

      const updated = await prisma.user.update({
        where: { id: session.user.id },
        data: { phone: newPhone },
        select: { id: true, name: true, email: true, phone: true, documentId: true },
      });

      return NextResponse.json({ success: true, user: updated });
    }

    // purpose === "password"
    const newPassword = String(body?.newPassword ?? "");
    if (!isValidPassword(newPassword)) {
      return NextResponse.json({ error: PASSWORD_ERROR_MESSAGE }, { status: 400 });
    }

    const passwordHash = await bcrypt.hash(newPassword, 10);
    await prisma.user.update({
      where: { id: session.user.id },
      data: { passwordHash },
    });

    return NextResponse.json({ success: true });
  } catch (error: any) {
    console.error("[profile][OTP] Error al verificar:", error?.message);
    return NextResponse.json(
      { error: "No pudimos guardar los cambios. Intenta de nuevo." },
      { status: 500 }
    );
  }
}
