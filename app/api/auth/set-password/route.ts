// app/api/auth/set-password/route.ts
// ============================================================
// API ROUTE: Validar AuthToken y establecer contraseña del CONSUMER
//
// POST { token, password }
//   - Busca el AuthToken de tipo SET_PASSWORD (no usado, no expirado)
//   - Hashea la contraseña con bcryptjs
//   - Actualiza passwordHash en el User
//   - Marca el AuthToken como usedAt = now()
//   - Retorna { success: true }
// ============================================================

import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { isValidPassword, PASSWORD_ERROR_MESSAGE } from "@/lib/utils";
import bcrypt from "bcryptjs";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  try {
    const { token, password } = await req.json();

    if (!token || typeof token !== "string") {
      return NextResponse.json({ error: "Token requerido." }, { status: 400 });
    }
    if (!password || typeof password !== "string" || !isValidPassword(password)) {
      return NextResponse.json(
        { error: PASSWORD_ERROR_MESSAGE },
        { status: 400 }
      );
    }

    // Buscar el token válido
    const authToken = await prisma.authToken.findUnique({
      where: { token },
      include: { user: true },
    });

    if (!authToken) {
      return NextResponse.json(
        { error: "El enlace no es válido. Solicita uno nuevo desde el inicio de sesión." },
        { status: 404 }
      );
    }

    if (authToken.type !== "SET_PASSWORD") {
      return NextResponse.json(
        { error: "El tipo de token no es valido para esta operacion." },
        { status: 400 }
      );
    }

    if (authToken.usedAt) {
      return NextResponse.json(
        { error: "Este enlace ya fue utilizado. Si olvidaste tu contraseña, solicita uno nuevo." },
        { status: 410 }
      );
    }

    if (authToken.expiresAt < new Date()) {
      return NextResponse.json(
        { error: "El enlace ha expirado. Solicita uno nuevo desde «¿Olvidaste tu contraseña?»." },
        { status: 410 }
      );
    }

    // Hashear la nueva contraseña
    const passwordHash = await bcrypt.hash(password, 10);

    // Actualizar al usuario y marcar el token como usado en paralelo
    await prisma.$transaction([
      prisma.user.update({
        where: { id: authToken.userId },
        data: {
          passwordHash,
          emailVerified: new Date(),
          isActive: true,
        },
      }),
      prisma.authToken.update({
        where: { id: authToken.id },
        data: { usedAt: new Date() },
      }),
    ]);

    console.log(
      `[set-password] Contrasena establecida para usuario ${authToken.userId} (${authToken.user.email})`
    );

    return NextResponse.json({ success: true });
  } catch (error: any) {
    console.error("[set-password] Error:", error.message);
    return NextResponse.json({ error: "Error interno. Intenta nuevamente." }, { status: 500 });
  }
}
