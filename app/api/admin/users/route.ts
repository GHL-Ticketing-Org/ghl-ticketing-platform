// app/api/admin/users/route.ts
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { isValidPassword, PASSWORD_ERROR_MESSAGE, sanitizeText, EMAIL_REGEX } from "@/lib/utils";
import bcrypt from "bcryptjs";
import { RoleName } from "@prisma/client";
import { auth } from "@/auth";
import { AuthorizationError, requireRole } from "@/lib/auth-guard";
import { formatPeruTs, syncAuditoria, syncUsuario } from "@/lib/google-sheets";
import { getRequestAuditMeta } from "@/lib/audit-actor";
import { runAfterResponse } from "@/lib/after-response";

const ALLOWED_ROLES = ["SCANNER", "WAITER", "COORDINATOR"] as const;

export const dynamic = "force-dynamic";

export async function GET() {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: "No autenticado." }, { status: 401 });
  }

  try {
    await requireRole("SUPERADMIN");
  } catch (error) {
    if (error instanceof AuthorizationError) {
      return NextResponse.json(
        { error: "No autorizado. Se requiere rol SUPERADMIN." },
        { status: 403 }
      );
    }
    throw error;
  }

  const users = await prisma.user.findMany({
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      name: true,
      email: true,
      isActive: true,
      createdAt: true,
      role: { select: { name: true } },
    },
  });

  return NextResponse.json(users);
}

export async function POST(req: Request) {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: "No autenticado." }, { status: 401 });
  }

  try {
    await requireRole("SUPERADMIN");
  } catch (error) {
    if (error instanceof AuthorizationError) {
      return NextResponse.json(
        { error: "No autorizado. Se requiere rol SUPERADMIN." },
        { status: 403 }
      );
    }
    throw error;
  }

  try {
    const body = await req.json().catch(() => null);

    if (!body || typeof body !== "object") {
      return NextResponse.json({ error: "Body inválido." }, { status: 400 });
    }

    const raw = body as Record<string, unknown>;
    const name = sanitizeText(raw.name, 80);
    const email = String(raw.email ?? "").trim().toLowerCase();
    const password = raw.password;
    const roleName = raw.roleName;

    if (
      name.length < 2 ||
      !EMAIL_REGEX.test(email) ||
      typeof password !== "string" ||
      password.length < 8 ||
      typeof roleName !== "string"
    ) {
      return NextResponse.json(
        {
          error:
            "Datos inválidos. Se requiere name, email válido, password (mínimo 8 caracteres) y roleName.",
        },
        { status: 400 }
      );
    }

    if (!ALLOWED_ROLES.includes(roleName as (typeof ALLOWED_ROLES)[number])) {
      return NextResponse.json(
        { error: "Rol no permitido. Use SCANNER, WAITER o COORDINATOR." },
        { status: 400 }
      );
    }

    // SEGURIDAD: política de contraseñas fuertes antes de hashear.
    if (!isValidPassword(password)) {
      return NextResponse.json(
        { error: PASSWORD_ERROR_MESSAGE },
        { status: 400 }
      );
    }

    const existing = await prisma.user.findUnique({ where: { email } });
    if (existing) {
      return NextResponse.json({ error: "Email ya registrado." }, { status: 409 });
    }

    const role = await prisma.role.findUnique({
      where: { name: roleName as RoleName },
    });
    if (!role) {
      return NextResponse.json(
        { error: `El rol ${roleName} no existe.` },
        { status: 400 }
      );
    }

    const passwordHash = await bcrypt.hash(password, 10);

    const created = await prisma.user.create({
      data: {
        name,
        email,
        passwordHash,
        roleId: role.id,
        isActive: true,
      },
      include: { role: true },
    });

    const actorName =
      session.user.name || session.user.email || "Administrador";
    const auditMeta = getRequestAuditMeta(req);

    await runAfterResponse(async () => {
      try {
        await syncUsuario({
          id: created.id,
          nombre: created.name || created.email,
          email: created.email,
          rol: created.role.name,
          fechaRegistro: formatPeruTs(created.createdAt),
        });

        await syncAuditoria({
          entityId: created.id,
          accion: "CREATE_USER",
          entidad: "User",
          actor: actorName,
          valorAnterior: null,
          valorNuevo: {
            name: created.name,
            email: created.email,
            role: created.role.name,
            isActive: created.isActive,
          },
          fechaHora: formatPeruTs(new Date()),
          ip: auditMeta.ipAddress,
          resultado: "OK",
        });
      } catch (sheetErr) {
        console.error(
          "[admin/users] Error sincronizando usuario con Sheets:",
          (sheetErr as Error)?.message || sheetErr
        );
      }
    });

    return NextResponse.json({ success: true });
  } catch (error: unknown) {
    const prismaCode = (error as { code?: string } | null)?.code;
    if (prismaCode === "P2002") {
      return NextResponse.json({ error: "Email ya registrado." }, { status: 409 });
    }

    console.error("ERROR CREANDO USUARIO:", error);
    return NextResponse.json(
      { error: (error as Error)?.message || "Error interno" },
      { status: 500 }
    );
  }
}
