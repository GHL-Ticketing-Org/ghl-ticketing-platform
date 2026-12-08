// lib/profile-otp.ts
// ============================================================
// OTP PARA CAMBIOS DE PERFIL
// Código de 6 dígitos firmado en un JWT (10 min). No requiere
// tablas nuevas: el token viaja al cliente y se valida contra
// el hash del código.
// ============================================================

import crypto from "crypto";
import nodemailer from "nodemailer";
import { SignJWT, jwtVerify } from "jose";

export const PROFILE_OTP_TTL_SECONDS = 10 * 60;

export type ProfileOtpPurpose = "profile" | "email" | "password" | "phone";

export type ProfileOtpPayload = {
  userId: string;
  purpose: ProfileOtpPurpose;
  targetEmail: string;
  codeHash: string;
  name?: string;
  documentId?: string;
  newEmail?: string;
  newPhone?: string;
};

function otpSecret(): Uint8Array {
  const raw =
    process.env.AUTH_SECRET ?? process.env.NEXTAUTH_SECRET ?? "ghl-dev-otp-secret";
  return new TextEncoder().encode(raw);
}

export function generateOtpCode(): string {
  return String(crypto.randomInt(0, 1_000_000)).padStart(6, "0");
}

export function hashOtpCode(code: string): string {
  return crypto.createHash("sha256").update(code).digest("hex");
}

export async function signProfileOtp(payload: ProfileOtpPayload): Promise<string> {
  return new SignJWT({ ...payload })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${PROFILE_OTP_TTL_SECONDS}s`)
    .sign(otpSecret());
}

export async function verifyProfileOtpToken(token: string): Promise<ProfileOtpPayload> {
  const { payload } = await jwtVerify(token, otpSecret());

  if (
    typeof payload.userId !== "string" ||
    typeof payload.purpose !== "string" ||
    typeof payload.targetEmail !== "string" ||
    typeof payload.codeHash !== "string" ||
    !["profile", "email", "password", "phone"].includes(payload.purpose)
  ) {
    throw new Error("Token de verificación inválido.");
  }

  return payload as unknown as ProfileOtpPayload;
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
  ProfileOtpPurpose,
  { headline: string; body: string; subject: string }
> = {
  profile: {
    headline: "Confirma el cambio de tus datos",
    body: "Usa este código para actualizar tu nombre o documento de identidad. Si no solicitaste este cambio, ignora este mensaje.",
    subject: "Código para actualizar tus datos — GHL Lago Titicaca",
  },
  email: {
    headline: "Confirma tu nuevo correo",
    body: "Usa este código para validar este correo como el nuevo acceso de tu cuenta. Si no solicitaste este cambio, ignora este mensaje.",
    subject: "Confirma tu nuevo correo — GHL Lago Titicaca",
  },
  password: {
    headline: "Cambia tu contraseña",
    body: "Usa este código para establecer una nueva contraseña en tu cuenta. Si no solicitaste este cambio, ignora este mensaje.",
    subject: "Código para cambiar tu contraseña — GHL Lago Titicaca",
  },
  phone: {
    headline: "Confirma tu nuevo WhatsApp",
    body: "Usa este código para validar el nuevo número de WhatsApp de tu cuenta. Si no solicitaste este cambio, ignora este mensaje.",
    subject: "Confirma tu nuevo WhatsApp — GHL Lago Titicaca",
  },
};

export async function sendProfileOtpEmail(params: {
  to: string;
  name: string;
  code: string;
  purpose: ProfileOtpPurpose;
}): Promise<void> {
  const { to, code, purpose } = params;
  const name = escapeHtml(params.name);
  const copy = PURPOSE_COPY[purpose];

  const gmailUser = process.env.GMAIL_USER?.trim();
  const gmailPass = process.env.GMAIL_APP_PASSWORD?.trim();

  if (process.env.E2E_TEST === "1" || !gmailUser || !gmailPass) {
    console.warn(`[profile][OTP] Correo no configurado; código para ${to}: ${code}`);
    return;
  }

  const transporter = nodemailer.createTransport({
    service: "gmail",
    auth: { user: gmailUser, pass: gmailPass },
    socketTimeout: 8000,
    connectionTimeout: 5000,
  });

  await transporter.sendMail({
    from: `"GHL Lago Titicaca" <${gmailUser}>`,
    to,
    subject: copy.subject,
    html: `
      <div style="font-family:Arial,sans-serif;background:#F4F6F8;padding:32px 0;">
        <div style="max-width:520px;margin:0 auto;background:#FFFFFF;border:1px solid #E2E8F0;border-radius:12px;overflow:hidden;">
          <div style="background:#0F4C81;padding:24px 28px;">
            <p style="margin:0;font-size:11px;font-weight:700;letter-spacing:3px;color:#C5A059;text-transform:uppercase;">GHL Lago Titicaca</p>
            <h1 style="margin:8px 0 0;font-size:20px;color:#FFFFFF;">${copy.headline}</h1>
          </div>
          <div style="padding:28px;">
            <p style="margin:0 0 12px;font-size:15px;color:#0A1F2E;font-weight:700;">Hola, ${name}.</p>
            <p style="margin:0 0 20px;font-size:14px;color:#374151;line-height:1.6;">${copy.body}</p>
            <p style="margin:0;text-align:center;font-size:32px;letter-spacing:12px;font-weight:900;color:#0F4C81;font-family:monospace;">${code}</p>
            <p style="margin:20px 0 0;font-size:12px;color:#64748B;line-height:1.6;">El código vence en 10 minutos. Por seguridad, nunca compartas este código.</p>
          </div>
        </div>
      </div>
    `,
  });
}
