// app/api/contacto/route.ts
// ============================================================
// API INTERNA DEL FORMULARIO DE CONTACTO
//
// El formulario público (app/contacto/page.tsx) envía un POST aquí.
// El correo se despacha con el transporter de Nodemailer ya
// configurado (GMAIL_USER / GMAIL_APP_PASSWORD) a través de
// submitContactMessage, el mismo servicio que usan los tickets.
// ============================================================

import { NextResponse } from "next/server";
import { submitContactMessage } from "@/app/actions/contact";

// Nodemailer necesita el runtime de Node.js (no Edge).
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const RATE_LIMIT_WINDOW_MS = 10 * 60 * 1000;
const RATE_LIMIT_MAX = 5;

const globalForContact = globalThis as unknown as {
  contactRateLimit?: Map<string, number[]>;
};

function getClientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0]?.trim() || "unknown";
  return request.headers.get("x-real-ip")?.trim() || "unknown";
}

function isRateLimited(ip: string): boolean {
  const store =
    globalForContact.contactRateLimit ??
    (globalForContact.contactRateLimit = new Map<string, number[]>());

  const now = Date.now();
  const recent = (store.get(ip) ?? []).filter(
    (timestamp) => now - timestamp < RATE_LIMIT_WINDOW_MS
  );

  if (recent.length >= RATE_LIMIT_MAX) {
    store.set(ip, recent);
    return true;
  }

  recent.push(now);
  store.set(ip, recent);
  return false;
}

export async function POST(request: Request) {
  if (isRateLimited(getClientIp(request))) {
    return NextResponse.json(
      {
        success: false,
        error:
          "Recibimos varios mensajes tuyos. Espera unos minutos o escríbenos por WhatsApp.",
      },
      { status: 429 }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { success: false, error: "Solicitud inválida." },
      { status: 400 }
    );
  }

  const payload = (body ?? {}) as Record<string, unknown>;

  try {
    const result = await submitContactMessage({
      name: String(payload.name ?? ""),
      email: String(payload.email ?? ""),
      subject: String(payload.subject ?? ""),
      message: String(payload.message ?? ""),
    });

    return NextResponse.json(result, { status: result.success ? 200 : 400 });
  } catch (error) {
    console.error("[api/contacto] Error inesperado:", error);
    return NextResponse.json(
      {
        success: false,
        error:
          "Hubo un problema al enviar tu mensaje. Por favor, contáctanos por WhatsApp.",
      },
      { status: 500 }
    );
  }
}
