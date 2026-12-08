// app/api/test-email/route.ts
// Endpoint interno de diagnóstico:
//   GET /api/test-email?config=1  → reporte de variables de entorno (sin secretos)
//   GET /api/test-email?to=x@y    → envía un correo de prueba
// Siempre requiere Authorization: Bearer <CRON_SECRET|INTERNAL_SECRET>.
import { NextResponse } from "next/server";
import nodemailer from "nodemailer";
import {
  getGmailConfig,
  validateEnvironment,
} from "@/lib/env";

export async function GET(req: Request) {
  // Sin secreto el endpoint no existe: evita usar el SMTP para spam.
  const secret = process.env.CRON_SECRET ?? process.env.INTERNAL_SECRET;
  const authHeader = req.headers.get("authorization");
  if (!secret || authHeader !== `Bearer ${secret}`) {
    return new NextResponse(null, { status: 404 });
  }

  const url = new URL(req.url);

  // Diagnóstico de configuración (nunca devuelve valores de secretos).
  if (url.searchParams.get("config") === "1") {
    const report = validateEnvironment({ mode: "runtime" });
    return NextResponse.json(report, {
      status: report.ok ? 200 : 503,
    });
  }

  try {
    const { user, pass } = getGmailConfig();
    const targetEmail = url.searchParams.get("to")?.trim() || user;

    console.log("[test-email] Probando SMTP con GMAIL_USER:", user);

    const transporter = nodemailer.createTransport({
      service: "gmail",
      auth: { user, pass },
    });

    // 1. Verificar conexión
    await transporter.verify();
    console.log("[test-email] Conexión con Gmail exitosa.");

    // 2. Enviar correo
    const info = await transporter.sendMail({
      from: `"Prueba GHL" <${user}>`,
      to: targetEmail,
      subject: "Prueba de Aislamiento - GHL",
      text: "Si ves esto, Gmail funciona. El error está en otro lado.",
    });

    return NextResponse.json({
      success: true,
      message: `Correo enviado a ${targetEmail}`,
      messageId: info.messageId,
    });
  } catch (error: any) {
    console.error("❌ ERROR DE GMAIL:", error);
    return NextResponse.json(
      {
        success: false,
        error: error.message,
        code: error.code,
      },
      { status: 500 }
    );
  }
}
