// app/actions/confirm.ts
// ============================================================
// CONFIRMACIÓN DE PAGO — WRAPPER DE AUTORIZACIÓN/HTTP
//
// La lógica de negocio vive en lib/confirm-order.ts para poder
// probarla E2E sin contexto de request. Este archivo solo:
//  1. exige rol COORDINATOR/SUPERADMIN,
//  2. captura IP/user-agent,
//  3. delega en confirmOrderPayment,
//  4. revalida las rutas afectadas.
//
// La notificación por WhatsApp (lib/whatsapp.ts -> whatsapp-bot)
// se dispara dentro de confirmOrderPayment / confirmOrderFinalBalance,
// justo después del correo. Así este wrapper y el flujo E2E envían
// el mensaje exactamente una vez, sin duplicados.
// ============================================================

"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { requireRole } from "@/lib/auth-guard";
import {
  confirmOrderPayment,
  confirmOrderFinalBalance,
  confirmReservationOrder,
} from "@/lib/confirm-order";

export async function confirmPayment(formData: FormData) {
  const { userId: actorId } = await requireRole("COORDINATOR", "SUPERADMIN");

  const headersList = await headers();
  const ipAddress =
    headersList.get("x-forwarded-for")?.split(",")[0].trim() ??
    headersList.get("x-real-ip") ??
    "unknown";
  const userAgent = headersList.get("user-agent") ?? "unknown";

  const orderId = formData.get("orderId") as string;
  const code = formData.get("code") as string;

  if (!orderId || !code) {
    return { error: "Datos incompletos." };
  }

  const result = await confirmOrderPayment({
    orderId,
    code,
    actorId,
    ipAddress,
    userAgent,
  });

  if ("success" in result) {
    revalidatePath(`/coordinador/ordenes/${code}`);
    revalidatePath(`/admin/ordenes/${code}`);
    revalidatePath("/coordinador");
    revalidatePath("/admin");
  }

  return result;
}

/**
 * Confirma una reserva sin cobro online (accessModel RESERVATION o
 * plan "EVENT" / pago 100% en puerta). No registra dinero: deja la
 * orden en PENDING_BALANCE y envía el correo + WhatsApp de reserva.
 */
export async function confirmReservation(formData: FormData) {
  const { userId: actorId } = await requireRole("COORDINATOR", "SUPERADMIN");

  const orderId = formData.get("orderId") as string;
  const code = formData.get("code") as string;

  if (!orderId || !code) {
    return { error: "Datos incompletos." };
  }

  const headersList = await headers();
  const ipAddress =
    headersList.get("x-forwarded-for")?.split(",")[0].trim() ??
    headersList.get("x-real-ip") ??
    "unknown";
  const userAgent = headersList.get("user-agent") ?? "unknown";

  const result = await confirmReservationOrder({
    orderId,
    actorId,
    ipAddress,
    userAgent,
  });

  if ("success" in result) {
    revalidatePath(`/coordinador/ordenes/${code}`);
    revalidatePath(`/admin/ordenes/${code}`);
    revalidatePath(`/orden/${code}`);
    revalidatePath("/coordinador");
    revalidatePath("/admin");
    revalidatePath("/mozos");
  }

  return result;
}

/**
 * Cobra el saldo pendiente (pago parcial) en la puerta del evento.
 * Los QRs ya fueron emitidos al confirmar el primer pago; aquí se
 * marca la orden como PAID y se reenvían los enlaces al cliente.
 */
export async function confirmFinalBalance(formData: FormData) {
  const { userId: actorId } = await requireRole("COORDINATOR", "SUPERADMIN");

  const orderId = formData.get("orderId") as string;
  const code = formData.get("code") as string;

  if (!orderId || !code) {
    return { error: "Datos incompletos." };
  }

  const headersList = await headers();
  const ipAddress =
    headersList.get("x-forwarded-for")?.split(",")[0].trim() ??
    headersList.get("x-real-ip") ??
    "unknown";
  const userAgent = headersList.get("user-agent") ?? "unknown";

  const result = await confirmOrderFinalBalance({
    orderId,
    actorId,
    ipAddress,
    userAgent,
  });

  if ("success" in result) {
    revalidatePath(`/coordinador/ordenes/${code}`);
    revalidatePath(`/admin/ordenes/${code}`);
    revalidatePath("/coordinador");
    revalidatePath("/admin");
    revalidatePath("/mozos");
  }

  return result;
}
