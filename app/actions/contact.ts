// app/actions/contact.ts
// ============================================================
// FORMULARIO DE CONTACTO — SITIO PÚBLICO
//
// Envía el mensaje del visitante al buzón del sistema de tickets
// (GMAIL_USER / CONTACT_EMAIL) usando el MISMO transporter
// (Nodemailer singleton) que los tickets, con replyTo del
// remitente para responder directo.
// ============================================================

"use server";

import { sendSystemMail } from "@/app/actions/email";

// Destino del formulario: el mismo buzón que usa el sistema de tickets.
const CONTACT_TO =
  process.env.CONTACT_EMAIL?.trim() ||
  process.env.GMAIL_USER?.trim() ||
  "glt.soporteti@gmail.com";
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export type ContactActionResult =
  | { success: true }
  | { success: false; error: string };

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function clean(value: unknown, maxLength: number): string {
  return typeof value === "string" ? value.trim().slice(0, maxLength) : "";
}

function buildContactHtml(params: {
  name: string;
  email: string;
  subject: string;
  message: string;
}): string {
  const rows: Array<[string, string]> = [
    ["Nombre", params.name],
    ["Correo", params.email],
    ["Asunto", params.subject],
  ];

  return `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Nuevo mensaje de contacto</title>
</head>
<body style="margin:0;padding:0;background:#F4F6F8;font-family:Arial,Helvetica,sans-serif;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F4F6F8;padding:32px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#FFFFFF;border-radius:16px;overflow:hidden;box-shadow:0 12px 32px -20px rgba(11,25,56,0.35);">
          <tr>
            <td style="background:#0F4C81;padding:28px 32px;">
              <p style="margin:0;color:#C5A059;font-size:11px;letter-spacing:3px;text-transform:uppercase;font-weight:bold;">Hotel Lago Titicaca</p>
              <h1 style="margin:8px 0 0;color:#FFFFFF;font-size:24px;line-height:1.2;">Nuevo mensaje desde la web</h1>
            </td>
          </tr>
          <tr>
            <td style="padding:32px;">
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
                ${rows
                  .map(
                    ([label, value]) => `<tr>
                  <td style="padding:0 0 14px;font-size:11px;letter-spacing:1.5px;text-transform:uppercase;color:#64748B;font-weight:bold;width:110px;vertical-align:top;">${label}</td>
                  <td style="padding:0 0 14px;font-size:14px;color:#0A1F2E;vertical-align:top;">${escapeHtml(value)}</td>
                </tr>`
                  )
                  .join("")}
              </table>
              <div style="margin-top:8px;padding:20px;background:#F4F6F8;border-left:3px solid #C5A059;border-radius:8px;">
                <p style="margin:0 0 8px;font-size:11px;letter-spacing:1.5px;text-transform:uppercase;color:#64748B;font-weight:bold;">Mensaje</p>
                <p style="margin:0;font-size:14px;line-height:1.7;color:#0A1F2E;white-space:pre-wrap;">${escapeHtml(
                  params.message
                )}</p>
              </div>
              <p style="margin:24px 0 0;font-size:12px;color:#94A3B8;">
                Responde a este correo para contactar directamente a ${escapeHtml(
                  params.name
                )}.
              </p>
            </td>
          </tr>
          <tr>
            <td style="background:#F8FAFC;padding:18px 32px;border-top:1px solid #E2E8F0;">
              <p style="margin:0;font-size:11px;color:#94A3B8;text-align:center;">
                Enviado desde el formulario de contacto de ghllagotiticaca.com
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

export async function submitContactMessage(input: {
  name: string;
  email: string;
  subject: string;
  message: string;
}): Promise<ContactActionResult> {
  const name = clean(input?.name, 120);
  const email = clean(input?.email, 180).toLowerCase();
  const subject = clean(input?.subject, 140) || "Consulta General";
  const message = clean(input?.message, 5000);

  if (name.length < 2) {
    return { success: false, error: "Ingresa tu nombre completo." };
  }
  if (!EMAIL_RE.test(email)) {
    return { success: false, error: "Ingresa un correo electrónico válido." };
  }
  if (message.length < 10) {
    return {
      success: false,
      error: "Cuéntanos un poco más: el mensaje debe tener al menos 10 caracteres.",
    };
  }

  const html = buildContactHtml({ name, email, subject, message });
  const text = [
    "Nuevo mensaje desde la web",
    "",
    `Nombre: ${name}`,
    `Correo: ${email}`,
    `Asunto: ${subject}`,
    "",
    "Mensaje:",
    message,
  ].join("\n");

  try {
    await sendSystemMail({
      to: CONTACT_TO,
      replyTo: email,
      subject: `[Web] ${subject} — ${name}`,
      html,
      text,
    });
    return { success: true };
  } catch (error) {
    console.error("[contacto] Error enviando mensaje:", error);
    return {
      success: false,
      error:
        "Hubo un problema al enviar tu mensaje. Por favor, contáctanos por WhatsApp.",
    };
  }
}
