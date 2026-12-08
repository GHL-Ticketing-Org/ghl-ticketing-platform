// lib/audit-actor.ts
// ============================================================
// RESOLUCIÓN DEL ACTOR REAL PARA AUDITORÍA FORENSE
//
// Google Sheets debe guardar el staff autenticado, no un nombre
// genérico ("Administrador") ni el comprador. Este helper obtiene el
// usuario de la sesión NextAuth y, si hace falta, su nombre desde la BD.
// ============================================================

import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";

export interface AuditActor {
  id: string | null;
  name: string;
}

/** Datos de red del request para las columnas IP / user-agent. */
export interface RequestAuditMeta {
  ipAddress: string;
  userAgent: string;
}

export function getRequestAuditMeta(request: Request): RequestAuditMeta {
  return {
    ipAddress:
      request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
      request.headers.get("x-real-ip") ||
      "",
    userAgent: request.headers.get("user-agent") || "",
  };
}

/** Resuelve un usuario por ID (útil cuando el actor ya es conocido). */
export async function resolveActorName(
  userId: string | null | undefined,
  fallback = "Sistema"
): Promise<string> {
  if (!userId) return fallback;

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { name: true, email: true },
  });

  return user?.name || user?.email || fallback;
}

/** Actor de la sesión actual (staff autenticado). */
export async function getAuditActor(fallback = "Sistema"): Promise<AuditActor> {
  const session = await auth();
  // @ts-ignore — sesión extendida por NextAuth
  const id = (session?.user?.id as string | undefined) ?? null;
  const sessionName = session?.user?.name || session?.user?.email || null;

  if (sessionName) {
    return { id, name: sessionName };
  }

  return { id, name: await resolveActorName(id, fallback) };
}
