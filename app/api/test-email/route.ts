// app/api/test-email/route.ts
import { NextResponse } from "next/server";
import nodemailer from "nodemailer";

export async function GET(req: Request) {
  // Endpoint interno de diagnóstico: sin secreto no existe.
  // Evita que cualquiera use el SMTP de la aplicación para spam.
  const secret = process.env.CRON_SECRET ?? process.env.INTERNAL_SECRET;
  const authHeader = req.headers.get("authorization");
  if (!secret || authHeader !== `Bearer ${secret}`) {
    return new NextResponse(null, { status: 404 });
  }

  const targetEmail = "adonnyua@gmail.com"; // El correo al que quieres enviar (puedes cambiarlo)

  try {
    console.log("--- INICIANDO PRUEBA DE CORREO ---");
    console.log("Usuario Gmail:", process.env.GMAIL_USER);
    console.log("Password existe:", !!process.env.GMAIL_APP_PASSWORD);

    const transporter = nodemailer.createTransport({
      service: "gmail",
      auth: {
        user: process.env.GMAIL_USER,
        pass: process.env.GMAIL_APP_PASSWORD,
      },
    });

    // 1. Verificar conexión
    await transporter.verify();
    console.log("✅ Conexión con Gmail exitosa.");

    // 2. Enviar correo
    const info = await transporter.sendMail({
      from: `"Prueba GHL" <${process.env.GMAIL_USER}>`,
      to: targetEmail,
      subject: "Prueba de Aislamiento - GHL",
      text: "Si ves esto, Gmail funciona. El error está en otro lado.",
    });

    return NextResponse.json({ 
      success: true, 
      message: `Correo enviado a ${targetEmail}`,
      messageId: info.messageId 
    });

  } catch (error: any) {
    console.error("❌ ERROR DE GMAIL:", error);
    return NextResponse.json({ 
      success: false, 
      error: error.message,
      code: error.code
    }, { status: 500 });
  }
}