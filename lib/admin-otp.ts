// lib/admin-otp.ts
// ============================================================
// OTP PARA OPERACIONES SENSIBLES DEL PANEL ADMIN
// Código de 6 dígitos firmado en un JWT (10 min). El token viaja
// al cliente y se valida contra el hash del código, sin tablas
// adicionales. El código SIEMPRE se envía al correo del admin.
// ============================================================

import crypto from "crypto";
import { SignJWT, jwtVerify } from "jose";
import { sendSystemMail } from "@/app/actions/email";

export const ADMIN_OTP_TTL_SECONDS = 10 * 60;

export type AdminOtpPurpose = "staff-password" | "temp-password";

export type AdminOtpPayload = {
  userId: string;
  purpose: AdminOtpPurpose;
  targetEmail: string;
  codeHash: string;
};

function otpSecret(): Uint8Array {
  const raw =
    process.env.AUTH_SECRET ?? process.env.NEXTAUTH_SECRET ?? "ghl-dev-otp-secret";
  return new TextEncoder().encode(raw);
}

export function generateAdminOtpCode(): string {
  return String(crypto.randomInt(0, 1_000_000)).padStart(6, "0");
}

export function hashAdminOtpCode(code: string): string {
  return crypto.createHash("sha256").update(code).digest("hex");
}

export function verifyAdminOtpHash(code: string, expectedHash: string): boolean {
  const actual = Buffer.from(hashAdminOtpCode(code), "hex");
  const expected = Buffer.from(expectedHash, "hex");

  if (actual.length !== expected.length) return false;
  return crypto.timingSafeEqual(actual, expected);
}

export async function signAdminOtp(payload: AdminOtpPayload): Promise<string> {
  return new SignJWT({ ...payload })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${ADMIN_OTP_TTL_SECONDS}s`)
    .sign(otpSecret());
}

export async function verifyAdminOtpToken(
  token: string
): Promise<AdminOtpPayload> {
  const { payload } = await jwtVerify(token, otpSecret());

  if (
    typeof payload.userId !== "string" ||
    typeof payload.purpose !== "string" ||
    typeof payload.targetEmail !== "string" ||
    typeof payload.codeHash !== "string" ||
    !["staff-password", "temp-password"].includes(payload.purpose)
  ) {
    throw new Error("Token de verificación inválido.");
  }

  return payload as unknown as AdminOtpPayload;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

const PURPOSE_COPY: Record<
  AdminOtpPurpose,
  { headline: string; body: string; subject: string }
> = {
  "staff-password": {
    headline: "Cambio de contraseñas de staff",
    body: "Usa este código para autorizar el cambio de contraseña del personal (todos o un usuario específico). Si no solicitaste esta operación, ignora este mensaje y revisa el acceso al panel.",
    subject: "Código de seguridad — Staff del panel admin",
  },
  "temp-password": {
    headline: "Contraseña temporal para un cliente",
    body: "Usa este código para autorizar la generación de una contraseña temporal para un cliente. La contraseña caduca en 5 minutos y no modifica la contraseña original. Si no solicitaste esta operación, ignora este mensaje.",
    subject: "Código de seguridad — Contraseña temporal de cliente",
  },
};

export async function sendAdminOtpEmail(params: {
  to: string;
  code: string;
  purpose: AdminOtpPurpose;
  requestedBy: string;
}): Promise<void> {
  const { to, code, purpose } = params;
  const requestedBy = escapeHtml(params.requestedBy);
  const copy = PURPOSE_COPY[purpose];

  const html = `
      <div style="font-family:Arial,sans-serif;background:#F4F6F8;padding:32px 0;">
        <div style="max-width:520px;margin:0 auto;background:#FFFFFF;border:1px solid #E2E8F0;border-radius:16px;overflow:hidden;">
          <div style="background:#0B1938;padding:24px 28px;">
            <p style="margin:0;font-size:11px;font-weight:700;letter-spacing:3px;color:#C5A059;text-transform:uppercase;">GHL · Curae Control</p>
            <h1 style="margin:8px 0 0;font-size:20px;color:#FFFFFF;">${copy.headline}</h1>
          </div>
          <div style="padding:28px;">
            <p style="margin:0 0 12px;font-size:15px;color:#0A1F2E;font-weight:700;">Solicitud de ${requestedBy}.</p>
            <p style="margin:0 0 20px;font-size:14px;color:#374151;line-height:1.6;">${copy.body}</p>
            <p style="margin:0;text-align:center;font-size:32px;letter-spacing:12px;font-weight:900;color:#1D5BFF;font-family:monospace;">${code}</p>
            <p style="margin:20px 0 0;font-size:12px;color:#64748B;line-height:1.6;">El código vence en 10 minutos. Nunca compartas este código: autoriza operaciones sensibles sobre las cuentas.</p>
          </div>
        </div>
      </div>
    `;

  // Mismo transporter pool que los correos de tickets: envío REAL.
  await sendSystemMail({
    to,
    subject: copy.subject,
    html,
    text: `${copy.headline}. Tu código de verificación es ${code}. Vence en 10 minutos.`,
  });
}
