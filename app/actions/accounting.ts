// app/actions/accounting.ts
// ============================================================
// ENVÍO A CONTABILIDAD
//
// CAMBIOS DE SEGURIDAD:
// + requireRole guard: solo COORDINATOR y SUPERADMIN pueden
//   enviar vouchers a contabilidad.
// ============================================================

"use server";

import nodemailer from "nodemailer";
import { headers } from "next/headers";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth-guard";
import { getLimaDate } from "@/lib/dates";
import { getGmailConfig, readEnv } from "@/lib/env";
import { syncOrderToSheetsById } from "@/lib/google-sheets";
import { resolveActorName } from "@/lib/audit-actor";
import { runAfterResponse } from "@/lib/after-response";

export async function sendToAccounting(formData: FormData) {
  // ✅ GUARD DE ROL — bloquea acceso anónimo o de roles sin permisos
  const { userId: actorId } = await requireRole("COORDINATOR", "SUPERADMIN");

  const orderId = formData.get("orderId") as string;
  const voucherFile = formData.get("voucher") as File | null;

  try {
    const order = await prisma.order.findUnique({
      where: { id: orderId },
      include: { event: true },
    });

    if (!order) return { success: false, error: "Orden no encontrada." };
    if (!voucherFile) return { success: false, error: "Debes adjuntar un voucher." };

    // Correo de contabilidad configurable; se conserva el valor histórico
    // como fallback para no romper el flujo actual.
    const ACCOUNTING_EMAIL = readEnv("ACCOUNTING_EMAIL") ?? "ghlpuno.ti@gmail.com";
    const { user: COMPANY_EMAIL, pass: gmailPass } = getGmailConfig();

    const transporter = nodemailer.createTransport({
      service: "gmail",
      auth: { user: COMPANY_EMAIL, pass: gmailPass },
    });

    // Convertir el archivo a buffer para adjuntarlo
    const bytes = await voucherFile.arrayBuffer();
    const buffer = Buffer.from(bytes);

    const html = `
      <div style="font-family: Arial, sans-serif; color: #333;">
        <h2 style="color: #0F4C81;">Solicitud de Validación de Pago</h2>
        <p>Hola equipo de Contabilidad, por favor verifiquen el siguiente pago:</p>
        <ul>
          <li><strong>Cliente:</strong> ${order.buyerName}</li>
          <li><strong>DNI/RUC:</strong> ${order.buyerDocument}</li>
          <li><strong>Evento:</strong> ${order.event.title}</li>
          <li><strong>Código Orden:</strong> ${order.code}</li>
          <li><strong>Monto:</strong> S/ ${Number(order.total).toFixed(2)}</li>
        </ul>
        <p>El comprobante de pago se encuentra adjunto a este correo.</p>
      </div>
    `;

    await transporter.sendMail({
      from: `"GHL Titicaca" <${COMPANY_EMAIL}>`,
      to: ACCOUNTING_EMAIL,
      subject: `Validación de Pago: Orden ${order.code} - ${order.buyerName}`,
      html,
      attachments: [
        {
          filename: voucherFile.name,
          content: buffer,
        },
      ],
    });

    // Réplica unificada al Data Warehouse: escribe en ÓRDENES reales,
    // actualiza TICKETS/CONSUMOS y deja la auditoría forense. Ya no usa
    // SheetSyncQueue ni la pestaña legacy Sheet1.
    const requestHeaders = await headers().catch(() => null);
    const ipAddress =
      requestHeaders?.get("x-forwarded-for")?.split(",")[0]?.trim() ||
      requestHeaders?.get("x-real-ip") ||
      "";
    const userAgent = requestHeaders?.get("user-agent") || "";

    await runAfterResponse(async () => {
      try {
        const actorName = await resolveActorName(actorId, "Contabilidad");
        await syncOrderToSheetsById(
          order.id,
          order.status === "PAID" ? "PAGADO" : "PENDIENTE",
          {
            actor: actorName,
            actorId,
            action: "SEND_TO_ACCOUNTING",
            before: {
              status: order.status,
              accountingValidatedAt:
                order.accountingValidatedAt?.toISOString() ?? null,
            },
            after: {
              status: order.status,
              voucher: voucherFile.name,
              sentAt: getLimaDate(),
            },
            ipAddress,
            userAgent,
            result: "OK",
          }
        );
      } catch (sheetErr) {
        console.warn("[accounting] No se pudo sincronizar con Sheets:", sheetErr);
      }
    });

    return { success: true };
  } catch (error: any) {
    console.error("Error enviando a contabilidad:", error);
    return { success: false, error: error.message };
  }
}
