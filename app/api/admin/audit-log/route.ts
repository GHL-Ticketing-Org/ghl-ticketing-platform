// app/api/admin/audit-log/route.ts
// ============================================================
// AUDIT LOG API — LÍNEA DE TIEMPO FORENSE
//
// GET /api/admin/audit-log
//
// Query params (todos opcionales):
//   entity     → filtra por entidad ("Order", "Ticket", "OrderItem")
//   entityId   → filtra por ID de entidad específica
//   actorId    → filtra por usuario que realizó la acción
//   action     → filtra por tipo de acción ("CONFIRM_PAYMENT", etc.)
//   from       → ISO 8601 — timestamp de inicio del rango
//   to         → ISO 8601 — timestamp de fin del rango
//   page       → número de página (default: 1)
//   limit      → registros por página (default: 50, máx: 200)
//
// Acceso: solo SUPERADMIN y COORDINATOR
// ============================================================

import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";

const ALLOWED_ROLES = ["SUPERADMIN", "COORDINATOR"];

export async function GET(req: NextRequest) {
  // ── Autenticación y autorización ──────────────────────────
  const session = await auth();
  // @ts-ignore — tipo extendido por NextAuth
  const userRole = session?.user?.role as string | undefined;

  if (!session || !userRole || !ALLOWED_ROLES.includes(userRole)) {
    return NextResponse.json(
      { error: "No autorizado. Se requiere rol SUPERADMIN o COORDINATOR." },
      { status: 401 }
    );
  }

  // ── Parseo de query params ─────────────────────────────────
  const { searchParams } = req.nextUrl;

  const entity   = searchParams.get("entity")   ?? undefined;
  const entityId = searchParams.get("entityId") ?? undefined;
  const actorId  = searchParams.get("actorId")  ?? undefined;
  const action   = searchParams.get("action")   ?? undefined;
  const from     = searchParams.get("from")     ?? undefined;
  const to       = searchParams.get("to")       ?? undefined;

  const page  = Math.max(1, parseInt(searchParams.get("page")  ?? "1",  10));
  const limit = Math.min(200, Math.max(1, parseInt(searchParams.get("limit") ?? "50", 10)));
  const skip  = (page - 1) * limit;

  // ── Construcción dinámica del filtro ──────────────────────
  const where: Record<string, any> = {};

  if (entity)   where.entity   = entity;
  if (entityId) where.entityId = entityId;
  if (actorId)  where.actorId  = actorId;
  if (action)   where.action   = action;

  if (from || to) {
    where.createdAt = {};
    if (from) where.createdAt.gte = new Date(from);
    if (to)   where.createdAt.lte = new Date(to);
  }

  // ── Consulta ──────────────────────────────────────────────
  const [total, logs] = await Promise.all([
    prisma.auditLog.count({ where }),
    prisma.auditLog.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip,
      take: limit,
      include: {
        actor: {
          select: { id: true, name: true, email: true },
        },
      },
    }),
  ]);

  // ── Respuesta ─────────────────────────────────────────────
  return NextResponse.json({
    data: logs,
    pagination: {
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
      hasNextPage: skip + limit < total,
    },
  });
}
