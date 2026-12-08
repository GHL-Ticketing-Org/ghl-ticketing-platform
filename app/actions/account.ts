// app/actions/account.ts
"use server";

import crypto from "crypto";
import { prisma } from "@/lib/prisma";
import { sendWelcomeEmail, sendPasswordResetEmail } from "@/lib/consumer-account";

export interface ActivationState {
  success?: boolean;
  message?: string;
  error?: string;
}

export interface PasswordResetState {
  success?: boolean;
  message?: string;
  error?: string;
}

export async function requestAccountActivation(
  _prevState: ActivationState,
  formData: FormData
): Promise<ActivationState> {
  void _prevState;

  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const isValidEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);

  if (!isValidEmail) {
    return { error: "Ingresa un correo válido." };
  }

  const user = await prisma.user.findUnique({
    where: { email },
    include: { role: true },
  });

  if (user && user.role.name === "CONSUMER") {
    const token = crypto.randomBytes(32).toString("hex");
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

    // Un solo enlace vigente por usuario.
    await prisma.authToken.updateMany({
      where: { userId: user.id, type: "SET_PASSWORD", usedAt: null },
      data: { usedAt: new Date() },
    });

    await prisma.authToken.create({
      data: {
        token,
        userId: user.id,
        type: "SET_PASSWORD",
        expiresAt,
      },
    });

    const lastOrder = await prisma.order.findFirst({
      where: { buyerEmail: { equals: email, mode: "insensitive" } },
      orderBy: { createdAt: "desc" },
      select: { code: true },
    });

    void sendWelcomeEmail({
      email,
      name: user.name || "Cliente",
      token,
      orderCode: lastOrder?.code ?? "—",
    }).catch((error) => {
      console.error("[account-activation] No se pudo enviar el correo:", error);
    });
  }

  // Respuesta genérica para no revelar si el correo existe.
  return {
    success: true,
    message:
      "Si el correo está registrado, recibirás un enlace para activar tu cuenta y ver tus tickets.",
  };
}

// ============================================================
// RECUPERACIÓN DE CONTRASEÑA DESDE EL LOGIN
//
// El cliente (o cualquier usuario) pide un enlace a su correo.
// Respuesta SIEMPRE genérica: no se revela si el correo existe.
// El token es de un solo uso y vence en 1 hora. No interviene
// ningún administrador.
// ============================================================

const PASSWORD_RESET_TTL_MS = 60 * 60 * 1000;
const PASSWORD_RESET_COOLDOWN_MS = 60 * 1000;

export async function requestPasswordReset(
  _prevState: PasswordResetState,
  formData: FormData
): Promise<PasswordResetState> {
  void _prevState;

  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const isValidEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);

  if (!isValidEmail) {
    return { error: "Ingresa un correo válido." };
  }

  const genericResponse: PasswordResetState = {
    success: true,
    message:
      "Si el correo está registrado, recibirás un enlace para restablecer tu contraseña. Revisa también la carpeta de spam.",
  };

  try {
    const user = await prisma.user.findUnique({
      where: { email },
      select: { id: true, name: true, email: true, isActive: true },
    });

    if (!user || !user.isActive) return genericResponse;

    // Evita reenvíos en ráfaga: un enlace por minuto como máximo.
    const recentToken = await prisma.authToken.findFirst({
      where: {
        userId: user.id,
        type: "SET_PASSWORD",
        createdAt: { gt: new Date(Date.now() - PASSWORD_RESET_COOLDOWN_MS) },
      },
      select: { id: true },
    });

    if (recentToken) return genericResponse;

    const token = crypto.randomBytes(32).toString("hex");
    const expiresAt = new Date(Date.now() + PASSWORD_RESET_TTL_MS);

    // Un solo enlace vigente por usuario.
    await prisma.authToken.updateMany({
      where: { userId: user.id, type: "SET_PASSWORD", usedAt: null },
      data: { usedAt: new Date() },
    });

    await prisma.authToken.create({
      data: {
        token,
        userId: user.id,
        type: "SET_PASSWORD",
        expiresAt,
      },
    });

    await sendPasswordResetEmail({
      email: user.email,
      name: user.name || "Cliente",
      token,
    });
  } catch (error) {
    // No revelamos errores internos: la respuesta sigue siendo genérica.
    console.error("[password-reset] No se pudo procesar la solicitud:", error);
  }

  return genericResponse;
}
