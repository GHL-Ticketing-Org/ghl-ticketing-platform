// app/actions/users.ts
// ============================================================
// GESTIÓN DE USUARIOS DE STAFF Y CLIENTES
//
// CAMBIOS DE SEGURIDAD:
// + requireRole("SUPERADMIN") en TODAS las acciones.
// + Las operaciones masivas de contraseñas exigen un OTP de
//   6 dígitos enviado al correo del administrador.
// + Las contraseñas SIEMPRE se guardan hasheadas con bcrypt.
//   (No es posible "leer" contraseñas existentes: bcrypt es
//   un hash irreversible; por eso el flujo de clientes genera
//   credenciales temporales nuevas para exportar).
// ============================================================

"use server";

import crypto from "crypto";
import { prisma } from "@/lib/prisma";
import bcrypt from "bcryptjs";
import { revalidatePath } from "next/cache";
import { RoleName } from "@prisma/client";
import { AuthorizationError, requireRole } from "@/lib/auth-guard";
import { formatPeruTs, syncAuditoria, syncUsuario } from "@/lib/google-sheets";
import { resolveActorName } from "@/lib/audit-actor";
import { runAfterResponse } from "@/lib/after-response";
import { isValidPassword, PASSWORD_ERROR_MESSAGE, sanitizeText, EMAIL_REGEX } from "@/lib/utils";
import {
  generateAdminOtpCode,
  hashAdminOtpCode,
  sendAdminOtpEmail,
  signAdminOtp,
  verifyAdminOtpHash,
  verifyAdminOtpToken,
  type AdminOtpPurpose,
} from "@/lib/admin-otp";

const ALLOWED_ROLES = ["SCANNER", "WAITER", "COORDINATOR"] as const;
const STAFF_ROLES = ["SUPERADMIN", "COORDINATOR", "SCANNER", "WAITER"] as const;

export async function createStaffUser(formData: FormData) {
  // ✅ GUARD DE ROL — solo SUPERADMIN puede crear usuarios de staff
  const { userId: actorId } = await requireRole("SUPERADMIN");

  try {
    const name = sanitizeText(formData.get("name"), 80);
    const email = String(formData.get("email") ?? "").trim().toLowerCase();
    const password = String(formData.get("password") ?? "");
    const roleName = String(formData.get("role") ?? "") as RoleName;

    if (name.length < 2 || !EMAIL_REGEX.test(email) || !password || !roleName) {
      return { error: "Todos los campos son obligatorios y válidos." };
    }

    // SEGURIDAD: misma lista blanca de roles que la API de admin.
    if (!ALLOWED_ROLES.includes(roleName as (typeof ALLOWED_ROLES)[number])) {
      return { error: "Rol no permitido. Use SCANNER, WAITER o COORDINATOR." };
    }

    // SEGURIDAD: política de contraseñas fuertes antes de hashear.
    if (!isValidPassword(password)) {
      return { error: PASSWORD_ERROR_MESSAGE };
    }

    const existing = await prisma.user.findUnique({ where: { email } });
    if (existing) {
      return { error: "El correo ya está registrado." };
    }

    const role = await prisma.role.findUnique({ where: { name: roleName } });
    if (!role) {
      return { error: `El rol ${roleName} no existe en la base de datos. Ejecuta npx prisma db push.` };
    }

    // Verificamos si bcrypt está importado correctamente
    if (!bcrypt || typeof bcrypt.hash !== "function") {
      return { error: "La librería bcryptjs no está instalada o no se importó bien." };
    }

    const passwordHash = await bcrypt.hash(password, 10);

    const createdUser = await prisma.user.create({
      data: {
        name,
        email,
        passwordHash,
        roleId: role.id,
        isActive: true,
      },
    });

    await runAfterResponse(async () => {
      try {
        const actorName = await resolveActorName(actorId, "Administrador");

        await syncUsuario({
          id: createdUser.id,
          nombre: createdUser.name || createdUser.email,
          email: createdUser.email,
          rol: roleName,
          fechaRegistro: formatPeruTs(createdUser.createdAt),
        });

        await syncAuditoria({
          entityId: createdUser.id,
          accion: "CREATE_USER",
          entidad: "User",
          actor: actorName,
          valorAnterior: null,
          valorNuevo: {
            name: createdUser.name,
            email: createdUser.email,
            role: roleName,
            isActive: createdUser.isActive,
          },
          fechaHora: formatPeruTs(new Date()),
          resultado: "OK",
        });
      } catch (sheetErr) {
        console.error(
          "[users] Error sincronizando usuario con Sheets:",
          (sheetErr as Error)?.message || sheetErr
        );
      }
    });

    revalidatePath("/admin/usuarios");
    return { success: true };
  } catch (error: any) {
    console.error("ERROR CREANDO USUARIO:", error);
    return { error: error.message || "Error interno al crear el usuario." };
  }
}

// ============================================================
// OTP PARA OPERACIONES MASIVAS
// ============================================================

type OtpCheck =
  | { ok: true; userId: string }
  | { ok: false; error: string };

async function checkAdminOtp(
  otpToken: string,
  code: string,
  purpose: AdminOtpPurpose
): Promise<OtpCheck> {
  try {
    const { userId } = await requireRole("SUPERADMIN");
    const payload = await verifyAdminOtpToken(String(otpToken ?? ""));

    if (payload.purpose !== purpose) {
      return { ok: false, error: "El código no corresponde a esta operación." };
    }

    if (payload.userId !== userId) {
      return { ok: false, error: "El código fue solicitado por otro administrador." };
    }

    if (!/^\d{6}$/.test(String(code ?? ""))) {
      return { ok: false, error: "Ingresa el código de 6 dígitos." };
    }

    if (!verifyAdminOtpHash(String(code), payload.codeHash)) {
      return { ok: false, error: "Código incorrecto. Verifica el correo e intenta de nuevo." };
    }

    return { ok: true, userId };
  } catch (error: any) {
    if (error instanceof AuthorizationError) {
      return { ok: false, error: error.message };
    }
    console.error("ERROR VALIDANDO OTP ADMIN:", error);
    return {
      ok: false,
      error: "El código venció o no es válido. Solicita uno nuevo.",
    };
  }
}

// ============================================================
// CORREO DE RECUPERACIÓN DEL ADMIN
// ============================================================

export async function getAdminRecoveryEmail() {
  try {
    const { userId } = await requireRole("SUPERADMIN");

    const admin = await prisma.user.findUnique({
      where: { id: userId },
      select: { recoveryEmail: true },
    });

    if (!admin) {
      return { error: "No se encontró la cuenta del administrador." };
    }

    return {
      success: true as const,
      recoveryEmail: admin.recoveryEmail ?? null,
    };
  } catch (error: any) {
    if (error instanceof AuthorizationError) {
      return { error: error.message };
    }
    console.error("ERROR LEYENDO CORREO DE RECUPERACIÓN:", error);
    return { error: "No se pudo leer el correo de recuperación." };
  }
}

export async function updateAdminRecoveryEmail(email: string) {
  try {
    const { userId } = await requireRole("SUPERADMIN");
    const normalized = String(email ?? "").trim().toLowerCase();

    if (!EMAIL_REGEX.test(normalized)) {
      return { error: "Ingresa un correo de recuperación válido." };
    }

    const beforeUser = await prisma.user.findUnique({
      where: { id: userId },
      select: { recoveryEmail: true },
    });

    await prisma.user.update({
      where: { id: userId },
      data: { recoveryEmail: normalized },
    });

    await runAfterResponse(async () => {
      try {
        await syncAuditoria({
          entityId: userId,
          accion: "UPDATE_USER_RECOVERY_EMAIL",
          entidad: "User",
          actor: await resolveActorName(userId, "Administrador"),
          valorAnterior: { recoveryEmail: beforeUser?.recoveryEmail ?? null },
          valorNuevo: { recoveryEmail: normalized },
          fechaHora: formatPeruTs(new Date()),
          resultado: "OK",
        });
      } catch (sheetErr) {
        console.error(
          "[users] Error auditando correo de recuperación:",
          (sheetErr as Error)?.message || sheetErr
        );
      }
    });

    revalidatePath("/admin/usuarios");
    return { success: true as const, recoveryEmail: normalized };
  } catch (error: any) {
    if (error instanceof AuthorizationError) {
      return { error: error.message };
    }
    console.error("ERROR GUARDANDO CORREO DE RECUPERACIÓN:", error);
    return { error: "No se pudo guardar el correo de recuperación." };
  }
}

export async function requestAdminOtp(purpose: AdminOtpPurpose) {
  try {
    const { userId } = await requireRole("SUPERADMIN");

    if (!["staff-password", "temp-password"].includes(purpose)) {
      return { error: "Operación no permitida." };
    }

    const admin = await prisma.user.findUnique({
      where: { id: userId },
      select: { email: true, name: true, recoveryEmail: true },
    });

    if (!admin) {
      return { error: "No se encontró la cuenta del administrador." };
    }

    const destination = String(admin.recoveryEmail ?? "").trim().toLowerCase();

    // Sin correo configurado no se envía nada: el frontend abre el
    // formulario para configurarlo y reintenta automáticamente.
    if (!destination || !EMAIL_REGEX.test(destination)) {
      return {
        error: "Debes configurar un correo de recuperación primero.",
        code: "RECOVERY_EMAIL_REQUIRED" as const,
      };
    }

    const code = generateAdminOtpCode();
    const otpToken = await signAdminOtp({
      userId,
      purpose,
      targetEmail: destination,
      codeHash: hashAdminOtpCode(code),
    });

    try {
      await sendAdminOtpEmail({
        to: destination,
        code,
        purpose,
        requestedBy: admin.name || admin.email,
      });
    } catch (mailError: any) {
      console.error("[admin][OTP] Error enviando correo:", mailError?.message);
      return { error: "No se pudo enviar el correo de verificación. Intenta de nuevo." };
    }

    return {
      success: true as const,
      otpToken,
      destination,
    };
  } catch (error: any) {
    if (error instanceof AuthorizationError) {
      return { error: error.message };
    }
    console.error("ERROR SOLICITANDO OTP ADMIN:", error);
    return { error: "No se pudo iniciar la verificación." };
  }
}

export async function verifyAdminOtp(
  otpToken: string,
  code: string,
  purpose: AdminOtpPurpose
) {
  const result = await checkAdminOtp(otpToken, code, purpose);
  if (!result.ok) return { error: result.error };
  return { success: true as const };
}

// ============================================================
// CAMBIO MASIVO / INDIVIDUAL DE CONTRASEÑAS DE STAFF
// ============================================================

export async function adminUpdateStaffPasswords(input: {
  otpToken: string;
  code: string;
  newPassword: string;
  targetUserId?: string;
}) {
  const check = await checkAdminOtp(
    input?.otpToken,
    input?.code,
    "staff-password"
  );

  if (!check.ok) return { error: check.error };

  const password = String(input?.newPassword ?? "");

  if (!isValidPassword(password)) {
    return { error: PASSWORD_ERROR_MESSAGE };
  }

  try {
    const targetUserId = input?.targetUserId?.trim() || null;

    if (targetUserId) {
      const target = await prisma.user.findUnique({
        where: { id: targetUserId },
        select: { id: true, email: true, role: { select: { name: true } } },
      });

      if (!target) return { error: "El usuario no existe." };

      if (!STAFF_ROLES.includes(target.role.name as (typeof STAFF_ROLES)[number])) {
        return { error: "El usuario seleccionado no pertenece al staff." };
      }
    }

    const passwordHash = await bcrypt.hash(password, 10);

    const result = targetUserId
      ? await prisma.user.updateMany({
          where: {
            id: targetUserId,
            role: { name: { in: [...STAFF_ROLES] } },
          },
          data: { passwordHash },
        })
      : await prisma.user.updateMany({
          where: { role: { name: { in: [...STAFF_ROLES] } } },
          data: { passwordHash },
        });

    await prisma.auditLog.create({
      data: {
        actorId: check.userId,
        action: "BULK_UPDATE_STAFF_PASSWORD",
        entity: "User",
        entityId: targetUserId ?? "all-staff",
        after: { count: result.count },
      },
    });

    await runAfterResponse(async () => {
      try {
        await syncAuditoria({
          entityId: targetUserId ?? "all-staff",
          accion: "BULK_UPDATE_STAFF_PASSWORD",
          entidad: "User",
          actor: await resolveActorName(check.userId, "Administrador"),
          valorAnterior: { passwords: "hash anterior no legible" },
          valorNuevo: { updatedUsers: result.count },
          fechaHora: formatPeruTs(new Date()),
          resultado: "OK",
        });
      } catch (sheetErr) {
        console.error(
          "[users] Error auditando cambio de contraseñas:",
          (sheetErr as Error)?.message || sheetErr
        );
      }
    });

    revalidatePath("/admin/usuarios");
    return { success: true as const, count: result.count };
  } catch (error: any) {
    console.error("ERROR ACTUALIZANDO CONTRASEÑAS DE STAFF:", error);
    return { error: error.message || "No se pudieron actualizar las contraseñas." };
  }
}

// ============================================================
// CONTRASEÑA TEMPORAL PARA UN CLIENTE (UNA A LA VEZ)
//
// - Solo SUPERADMIN + OTP válido.
// - Genera 8 caracteres aleatorios.
// - Guarda SOLO el hash bcrypt en tempPassword (5 minutos).
// - NO toca passwordHash: la contraseña original sigue intacta.
// - Devuelve el texto plano UNA sola vez para mostrarlo al admin.
// ============================================================

const TEMP_PASSWORD_TTL_MINUTES = 5;

function generateTemporaryPasswordValue(): string {
  const upper = "ABCDEFGHJKLMNPQRSTUVWXYZ";
  const lower = "abcdefghijkmnopqrstuvwxyz";
  const digits = "23456789";
  const specials = "!@#$%&*";
  const all = upper + lower + digits + specials;

  const pick = (source: string) =>
    source[crypto.randomInt(0, source.length)];

  // Garantiza mayúscula, minúscula, número y especial en 8 caracteres.
  const chars = [pick(upper), pick(lower), pick(digits), pick(specials)];
  while (chars.length < 8) chars.push(pick(all));

  for (let i = chars.length - 1; i > 0; i--) {
    const j = crypto.randomInt(0, i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }

  return chars.join("");
}

export async function generateTempPassword(
  userId: string,
  otpToken: string,
  code: string
) {
  const check = await checkAdminOtp(otpToken, code, "temp-password");

  if (!check.ok) return { error: check.error };

  try {
    const id = String(userId ?? "").trim();
    if (!id) return { error: "Cliente inválido." };

    const target = await prisma.user.findUnique({
      where: { id },
      select: {
        id: true,
        name: true,
        email: true,
        role: { select: { name: true } },
      },
    });

    if (!target) return { error: "El cliente no existe." };

    if (target.role.name !== "CONSUMER") {
      return { error: "El usuario seleccionado no es un cliente." };
    }

    const password = generateTemporaryPasswordValue();
    const tempPassword = await bcrypt.hash(password, 10);
    const expiresAt = new Date(
      Date.now() + TEMP_PASSWORD_TTL_MINUTES * 60 * 1000
    );

    await prisma.user.update({
      where: { id: target.id },
      data: {
        // Solo la temporal. passwordHash permanece intacto.
        tempPassword,
        tempPasswordExpiresAt: expiresAt,
      },
    });

    await prisma.auditLog.create({
      data: {
        actorId: check.userId,
        action: "GENERATE_TEMP_PASSWORD",
        entity: "User",
        entityId: target.id,
        after: { expiresAt: expiresAt.toISOString() },
      },
    });

    await runAfterResponse(async () => {
      try {
        await syncAuditoria({
          entityId: target.id,
          accion: "GENERATE_TEMP_PASSWORD",
          entidad: "User",
          actor: await resolveActorName(check.userId, "Administrador"),
          valorAnterior: { tempPassword: null },
          valorNuevo: { tempPasswordExpiresAt: expiresAt.toISOString() },
          fechaHora: formatPeruTs(new Date()),
          resultado: "OK",
        });
      } catch (sheetErr) {
        console.error(
          "[users] Error auditando contraseña temporal:",
          (sheetErr as Error)?.message || sheetErr
        );
      }
    });

    revalidatePath("/admin/usuarios");

    return {
      success: true as const,
      password,
      expiresAt: expiresAt.toISOString(),
      user: {
        id: target.id,
        name: target.name,
        email: target.email,
      },
    };
  } catch (error: any) {
    console.error("ERROR GENERANDO CONTRASEÑA TEMPORAL:", error);
    return {
      error: error.message || "No se pudo generar la contraseña temporal.",
    };
  }
}
