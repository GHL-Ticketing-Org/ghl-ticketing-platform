// lib/consumer-account.ts
// ============================================================
// CREACION AUTOMATICA DE CUENTA CONSUMER AL COMPRAR
//
// Flujo:
//  1. Busca si ya existe un User con el email del comprador.
//  2. Si NO existe, crea el User con rol CONSUMER (sin password).
//  3. Genera un AuthToken de tipo SET_PASSWORD (expira en 7 dias).
//  4. Asocia el userId a la Orden creada.
//  5. Si el usuario es NUEVO, envia un correo de bienvenida con
//     el enlace para establecer su contrasena y ver sus tickets.
//
// NOTAS DE DISENO:
//  - Se ejecuta en modo fire-and-forget con try/catch en checkout.
//  - Si falla, NO cancela ni revierte la orden del cliente.
//  - Paleta GHL: Azul #0F4C81, Dorado #C5A059, Gris #F4F6F8, Azul Oscuro #0A1F2E.
//  - Sin emojis en el codigo ni en los textos.
// ============================================================

import { prisma } from "@/lib/prisma";
import crypto from "crypto";
import nodemailer from "nodemailer";
import { getPublicAppUrl } from "@/lib/app-url";
import { sendSystemMail } from "@/app/actions/email";

export interface ConsumerAccountParams {
  orderId: string;
  orderCode: string;
  email: string;
  name: string;
  phone?: string;
  document?: string;
}

export interface ConsumerAccountResult {
  userId: string;
  isNewUser: boolean;
  token?: string;
}

/**
 * Crea o recupera la cuenta de cliente (rol CONSUMER).
 * 1. Si no existe, crea el usuario con rol CONSUMER y sin contrasena.
 * 2. Asocia el userId a la orden.
 * 3. Si es nuevo usuario, genera AuthToken (SET_PASSWORD, 7 dias) y envia correo de bienvenida.
 */
export async function createOrGetConsumerAccount(
  params: ConsumerAccountParams
): Promise<ConsumerAccountResult> {
  const { orderId, orderCode, email, name, phone, document } = params;
  const normalizedEmail = email.trim();

  // 1. Buscar usuario existente (sin distinguir mayúsculas en el email)
  let user = await prisma.user.findFirst({
    where: { email: { equals: normalizedEmail, mode: "insensitive" } },
  });
  let isNewUser = false;

  if (!user) {
    // 2. Obtener el rol CONSUMER
    const consumerRole = await prisma.role.findUnique({
      where: { name: "CONSUMER" },
    });

    if (!consumerRole) {
      throw new Error("El rol CONSUMER no existe en la base de datos.");
    }

    // 3. Crear el usuario sin contrasena inicial
    user = await prisma.user.create({
      data: {
        email: normalizedEmail,
        name,
        phone: phone ?? null,
        documentId: document ?? null,
        passwordHash: null,
        isActive: true,
        roleId: consumerRole.id,
      },
    });
    isNewUser = true;

    console.log(`[consumer-account] Usuario CONSUMER creado: ${user.id} (${normalizedEmail})`);
  }

  // 4. Vincular el userId a la orden actual y a TODAS las compras previas
  //    hechas como invitado con el mismo correo (sin userId asignado).
  //    Asi, un invitado que luego crea su cuenta recupera sus tickets viejos.
  await prisma.order
    .updateMany({
      where: {
        userId: null,
        buyerEmail: { equals: normalizedEmail, mode: "insensitive" },
      },
      data: { userId: user.id },
    })
    .catch((err) => {
      console.error(
        `[consumer-account] Error vinculando órdenes históricas a ${normalizedEmail}:`,
        err
      );
    });

  await prisma.order
    .update({
      where: { id: orderId },
      data: { userId: user.id },
    })
    .catch((err) => {
      console.error(`[consumer-account] Error asociando userId a la orden ${orderCode}:`, err);
    });

  // 5. Asegurar token SET_PASSWORD. No solo para usuarios nuevos: tambien
  //    para cuentas creadas antes (o historicas) que aun no tienen contrasena.
  let rawToken: string | undefined;
  const needsPasswordSetup = !user.passwordHash;

  if (needsPasswordSetup) {
    const activeToken = await prisma.authToken.findFirst({
      where: {
        userId: user.id,
        type: "SET_PASSWORD",
        usedAt: null,
        expiresAt: { gt: new Date() },
      },
      orderBy: { createdAt: "desc" },
      select: { token: true },
    });

    rawToken = activeToken?.token;

    if (!rawToken) {
      rawToken = crypto.randomBytes(32).toString("hex");
      const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

      await prisma.authToken.create({
        data: {
          token: rawToken,
          userId: user.id,
          type: "SET_PASSWORD",
          expiresAt,
        },
      });
    }
  }

  // 6. Enviar correo de bienvenida/activacion si el usuario aun no tiene
  //    contrasena (fire-and-forget: la orden ya quedó vinculada al userId).
  if (rawToken) {
    void sendWelcomeEmail({
      email: normalizedEmail,
      name,
      token: rawToken,
      orderCode,
    }).catch((emailErr) => {
      console.error(`[consumer-account] Error enviando correo de bienvenida a ${normalizedEmail}:`, emailErr);
    });
  }

  return { userId: user.id, isNewUser, token: rawToken };
}

// Alias de compatibilidad
export const findOrCreateConsumerAccount = createOrGetConsumerAccount;

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/**
 * Envia el correo para restablecer la contrasena desde el login.
 * El enlace usa un AuthToken de un solo uso (SET_PASSWORD, 1 hora).
 */
export async function sendPasswordResetEmail(params: {
  email: string;
  name: string;
  token: string;
}): Promise<void> {
  const { email, name, token } = params;

  if (process.env.E2E_TEST === "1") {
    console.log(`[consumer-account][E2E] Correo de recuperación omitido para ${email}.`);
    return;
  }

  const appUrl = getPublicAppUrl();
  const resetUrl = `${appUrl}/establecer-contrasena?token=${token}&mode=reset`;
  const safeName = escapeHtml(name || "Cliente");
  const safeUrl = escapeHtml(resetUrl);

  await sendSystemMail({
    to: email,
    subject: "Restablece tu contraseña — GHL Lago Titicaca",
    text: `Hola, ${name || "Cliente"}. Restablece tu contraseña con este enlace (vence en 1 hora): ${resetUrl}. Si no lo solicitaste, ignora este mensaje.`,
    html: `
      <div style="font-family:Arial,sans-serif;background:#F4F6F8;padding:32px 0;">
        <div style="max-width:520px;margin:0 auto;background:#FFFFFF;border:1px solid #E2E8F0;border-radius:16px;overflow:hidden;">
          <div style="background:#0F4C81;padding:24px 28px;">
            <p style="margin:0;font-size:11px;font-weight:700;letter-spacing:3px;color:#C5A059;text-transform:uppercase;">GHL Lago Titicaca</p>
            <h1 style="margin:8px 0 0;font-size:20px;color:#FFFFFF;">Restablece tu contraseña</h1>
          </div>
          <div style="padding:28px;">
            <p style="margin:0 0 12px;font-size:15px;color:#0A1F2E;font-weight:700;">Hola, ${safeName}.</p>
            <p style="margin:0 0 22px;font-size:14px;color:#374151;line-height:1.6;">
              Recibimos una solicitud para restablecer la contraseña de tu cuenta. El enlace vence en 1 hora y solo puede usarse una vez.
            </p>
            <p style="margin:0 0 22px;text-align:center;">
              <a href="${safeUrl}" style="display:inline-block;background:#0F4C81;color:#FFFFFF;text-decoration:none;font-weight:700;font-size:14px;padding:14px 28px;border-radius:10px;">
                Crear nueva contraseña
              </a>
            </p>
            <p style="margin:0;font-size:12px;color:#64748B;line-height:1.6;">
              Si no solicitaste este cambio, ignora este mensaje: tu contraseña actual seguirá funcionando.
            </p>
          </div>
        </div>
      </div>
    `,
  });
}

/**
 * Envia el correo de bienvenida con el enlace para establecer contrasena.
 * Se llama solo cuando el usuario es NUEVO.
 */
export async function sendWelcomeEmail(params: {
  email: string;
  name: string;
  token: string;
  orderCode: string;
}): Promise<void> {
  if (process.env.E2E_TEST === "1") {
    console.log(`[consumer-account][E2E] Correo de bienvenida omitido para ${params.email}.`);
    return;
  }

  const { email, name, token, orderCode } = params;

  const gmailUser = process.env.GMAIL_USER?.trim();
  const gmailPass = process.env.GMAIL_APP_PASSWORD?.trim();

  if (!gmailUser || !gmailPass) {
    console.warn("[consumer-account] GMAIL no configurado. Correo de bienvenida omitido.");
    return;
  }

  const appUrl = getPublicAppUrl();
  const setPasswordUrl = `${appUrl}/establecer-contrasena?token=${token}`;
  const myOrdersUrl = `${appUrl}/mi-cuenta`;

  const transporter = nodemailer.createTransport({
    service: "gmail",
    auth: { user: gmailUser, pass: gmailPass },
    socketTimeout: 8000,
    connectionTimeout: 5000,
  });

  const html = buildWelcomeEmailHtml({ name, setPasswordUrl, myOrdersUrl, orderCode });

  await transporter.sendMail({
    from: `"GHL Lago Titicaca" <${gmailUser}>`,
    to: email,
    subject: "Bienvenido a GHL Lago Titicaca — Activa tu cuenta",
    html,
  });

  console.log(`[consumer-account] Correo de bienvenida enviado a ${email}`);
}

function buildWelcomeEmailHtml(params: {
  name: string;
  setPasswordUrl: string;
  myOrdersUrl: string;
  orderCode: string;
}): string {
  const { name, setPasswordUrl, myOrdersUrl, orderCode } = params;

  return `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Bienvenido a GHL Lago Titicaca</title>
</head>
<body style="margin:0; padding:0; background-color:#F4F6F8; font-family:Arial, sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0" style="background-color:#F4F6F8; padding:32px 0;">
    <tr>
      <td align="center">
        <table width="600" cellpadding="0" cellspacing="0" style="max-width:600px; width:100%;">

          <!-- ENCABEZADO INSTITUCIONAL -->
          <tr>
            <td style="background-color:#0F4C81; padding:28px 32px 20px 32px; border-radius:12px 12px 0 0;">
              <table width="100%" cellpadding="0" cellspacing="0">
                <tr>
                  <td>
                    <div style="background-color:#FFFFFF; display:inline-block; padding:6px 14px; border-radius:6px; margin-bottom:14px;">
                      <span style="font-size:22px; font-weight:900; color:#0F4C81; letter-spacing:-0.5px;">GHL</span>
                      <span style="font-size:9px; font-weight:700; color:#C5A059; letter-spacing:3px; margin-left:6px;">T I T I C A C A</span>
                    </div>
                    <p style="margin:0; font-size:11px; color:#C5A059; font-weight:700; letter-spacing:2px; text-transform:uppercase;">HOTEL LAGO TITICACA</p>
                  </td>
                </tr>
              </table>
              <h1 style="margin:16px 0 0 0; font-size:22px; font-weight:900; color:#FFFFFF; line-height:1.2;">
                Tu cuenta ha sido creada
              </h1>
              <p style="margin:6px 0 0 0; font-size:13px; color:#C5A059; font-weight:600;">
                Orden ${orderCode} — Gracias por tu compra
              </p>
            </td>
          </tr>

          <!-- FRANJA DORADA -->
          <tr>
            <td style="background-color:#C5A059; height:3px;"></td>
          </tr>

          <!-- CUERPO -->
          <tr>
            <td style="background-color:#FFFFFF; padding:32px;">
              <p style="margin:0 0 16px 0; font-size:15px; color:#0A1F2E; font-weight:700;">Hola, ${name}.</p>
              <p style="margin:0 0 16px 0; font-size:14px; color:#374151; line-height:1.6;">
                Hemos creado una cuenta en el sistema de GHL Lago Titicaca asociada a tu correo electronico. 
                Con esta cuenta podras acceder a tus tickets digitales, ver el historial de compras y gestionar tu informacion.
              </p>
              <p style="margin:0 0 24px 0; font-size:14px; color:#374151; line-height:1.6;">
                Para activar tu cuenta y establecer tu contrasena de acceso, haz clic en el boton a continuacion.
                Este enlace es valido por <strong>7 dias</strong>.
              </p>

              <!-- BOTON PRINCIPAL -->
              <table cellpadding="0" cellspacing="0" width="100%" style="margin-bottom:24px;">
                <tr>
                  <td align="center">
                    <a href="${setPasswordUrl}"
                       style="display:inline-block; background-color:#0F4C81; color:#FFFFFF; font-size:14px; font-weight:700;
                              padding:14px 32px; border-radius:8px; text-decoration:none; letter-spacing:0.5px;
                              text-transform:uppercase;">
                      Establecer contrasena y ver mis tickets
                    </a>
                  </td>
                </tr>
              </table>

              <!-- SEPARADOR -->
              <hr style="border:none; border-top:1px solid #E5E7EB; margin:24px 0;" />

              <!-- DETALLE DE ORDEN -->
              <table cellpadding="0" cellspacing="0" width="100%" style="background-color:#F4F6F8; border-radius:8px; padding:16px; margin-bottom:24px;">
                <tr>
                  <td style="padding:16px;">
                    <p style="margin:0 0 8px 0; font-size:11px; color:#6B7280; font-weight:700; letter-spacing:1.5px; text-transform:uppercase;">
                      Tu orden de compra
                    </p>
                    <p style="margin:0; font-size:14px; font-weight:700; color:#0A1F2E; font-family:monospace;">
                      ${orderCode}
                    </p>
                  </td>
                </tr>
              </table>

              <!-- BOTON SECUNDARIO: MI CUENTA -->
              <table cellpadding="0" cellspacing="0" width="100%" style="margin-bottom:12px;">
                <tr>
                  <td align="center">
                    <a href="${myOrdersUrl}"
                       style="display:inline-block; background-color:transparent; color:#0F4C81; font-size:13px;
                              font-weight:700; padding:12px 28px; border-radius:8px; text-decoration:none;
                              border:2px solid #0F4C81; text-transform:uppercase; letter-spacing:0.5px;">
                      Ir a Mi Cuenta
                    </a>
                  </td>
                </tr>
              </table>

              <!-- NOTA DE SEGURIDAD -->
              <p style="margin:24px 0 0 0; font-size:12px; color:#9CA3AF; line-height:1.6; text-align:center;">
                Si no realizaste esta compra o no reconoces esta cuenta, puedes ignorar este correo.<br/>
                El enlace de activacion vencera automaticamente en 7 dias.
              </p>
            </td>
          </tr>

          <!-- PIE DE PAGINA -->
          <tr>
            <td style="background-color:#0A1F2E; padding:20px 32px; border-radius:0 0 12px 12px;">
              <p style="margin:0; font-size:11px; color:#6B7280; text-align:center;">
                Hotel GHL Lago Titicaca — Sistema de Eventos y Ticketing<br/>
                Este es un correo automatico institucional.
              </p>
            </td>
          </tr>

        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}
