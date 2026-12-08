// lib/auth-guard.ts
// ============================================================
// HELPER DE AUTORIZACIÓN REUTILIZABLE PARA SERVER ACTIONS
// Cada Server Action debe llamar requireRole() como primera
// instrucción para evitar acceso no autorizado vía /_next/action
// ============================================================

import { auth } from "@/auth";
import { RoleName } from "@prisma/client";

export class AuthorizationError extends Error {
  constructor(message = "No tienes permisos para realizar esta acción.") {
    super(message);
    this.name = "AuthorizationError";
  }
}

/**
 * Verifica que el usuario autenticado tenga uno de los roles permitidos.
 * Lanza AuthorizationError si no está autenticado o no tiene el rol correcto.
 *
 * @example
 * // En una Server Action de admin:
 * const { userId } = await requireRole("SUPERADMIN");
 *
 * @example
 * // En una Server Action de coordinador:
 * const { userId, role } = await requireRole("COORDINATOR", "SUPERADMIN");
 */
export async function requireRole(
  ...allowedRoles: RoleName[]
): Promise<{ userId: string; role: RoleName }> {
  const session = await auth();

  // @ts-ignore — el tipo de sesión extendido por NextAuth incluye role e id
  const userRole = session?.user?.role as RoleName | undefined;
  // @ts-ignore
  const userId = session?.user?.id as string | undefined;

  if (!session || !userRole || !userId) {
    throw new AuthorizationError("Debes iniciar sesión para continuar.");
  }

  if (!allowedRoles.includes(userRole)) {
    throw new AuthorizationError(
      `Tu rol '${userRole}' no tiene acceso a esta operación. Requerido: ${allowedRoles.join(" | ")}.`
    );
  }

  return { userId, role: userRole };
}
