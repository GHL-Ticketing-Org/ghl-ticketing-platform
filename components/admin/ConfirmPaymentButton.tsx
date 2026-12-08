// components/admin/ConfirmPaymentButton.tsx
// ============================================================
// BOTÓN DE CONFIRMACIÓN DE PAGO CON FEEDBACK EN TIEMPO REAL
//
// FASE 4 — FEEDBACK DINÁMICO POR accessModel:
// - TICKETED: "Tickets QR enviados al cliente"
// - FREE_ENTRY: "Voucher de Consumo generado y enviado"
// - RESERVATION: "Confirmación de reserva enviada"
// - Fallo de correo: Cartel de advertencia con error de SMTP
//
// Reglas estrictas: Sin emojis, paleta corporativa GHL.
// ============================================================
"use client";

import { useState } from "react";
import { CheckCircle2, Mail, AlertTriangle, Loader2, Utensils, CalendarCheck } from "lucide-react";
import { confirmPayment } from "@/app/actions/confirm";

interface ConfirmPaymentButtonProps {
  orderId: string;
  orderCode: string;
  buyerEmail: string;
  accessModel?: string;
}

type ResultState =
  | { status: "idle" }
  | { status: "loading" }
  | { status: "success"; message: string; model: string }
  | { status: "email_failed"; message: string; emailError?: string }
  | { status: "already_confirmed" }
  | { status: "error"; message: string };

export default function ConfirmPaymentButton({
  orderId,
  orderCode,
  buyerEmail,
  accessModel,
}: ConfirmPaymentButtonProps) {
  const [result, setResult] = useState<ResultState>({ status: "idle" });

  const handleConfirm = async () => {
    if (result.status === "loading") return;
    setResult({ status: "loading" });

    try {
      const formData = new FormData();
      formData.set("orderId", orderId);
      formData.set("code", orderCode);

      const res = await confirmPayment(formData);

      if ("success" in res && res.success) {
        if (res.alreadyConfirmed) {
          setResult({ status: "already_confirmed" });
          setTimeout(() => window.location.reload(), 1500);
          return;
        }

        const effectiveModel = res.accessModel || accessModel || "TICKETED";
        const resolvedPaymentType = res.paymentType ?? res.paymentPlan ?? "FULL";
        const isPartialPayment = resolvedPaymentType !== "FULL";

        if (res.notificationQueued || res.emailSent) {
          const queued = res.notificationQueued === true;
          let message = queued
            ? "Pago confirmado. Tickets y QRs en camino al cliente."
            : "Tickets QR enviados al cliente";
          if (isPartialPayment) {
            const pending =
              typeof res.pendingBalance === "number"
                ? res.pendingBalance.toFixed(2)
                : "—";
            message = `Pago ${
              resolvedPaymentType === "HALF" ? "del 50%" : "personalizado"
            } registrado. Saldo pendiente: S/ ${pending}. ${
              queued
                ? "Tickets y QRs en camino al cliente."
                : "Tickets y QRs enviados al cliente."
            }`;
          } else if (effectiveModel === "FREE_ENTRY") {
            message = queued
              ? "Voucher de Consumo generado. Enviándolo al cliente."
              : "Voucher de Consumo generado y enviado";
          } else if (effectiveModel === "RESERVATION") {
            message = queued
              ? "Reserva confirmada. Enviando la notificación al cliente."
              : "Confirmación de reserva enviada";
          }

          setResult({
            status: "success",
            message,
            model: effectiveModel,
          });
        } else {
          // El correo falló
          setResult({
            status: "email_failed",
            message: "Pago confirmado, pero el correo no se pudo enviar.",
            emailError: res.emailError || "Error en el servidor de correo SMTP.",
          });
        }
        setTimeout(() => window.location.reload(), 2500);
      } else {
        setResult({
          status: "error",
          message:
            ("error" in res && res.error) || "Error inesperado al confirmar el pago.",
        });
      }
    } catch (err: any) {
      setResult({ status: "error", message: err.message || "Error al conectar con el servidor." });
    }
  };

  if (result.status === "loading") {
    return (
      <div className="w-full flex flex-col items-center gap-3 py-4">
        <Loader2 className="w-8 h-8 text-[#1D5BFF] animate-spin" />
        <div className="text-center">
          <p className="text-[#0B1938] font-bold text-sm">Procesando confirmación...</p>
          <p className="text-slate-500 text-xs mt-1">
            Validando pago y emitiendo los códigos de acceso...
          </p>
        </div>
      </div>
    );
  }

  // FEEDBACK DINÁMICO DE ÉXITO (SEGÚN accessModel)
  if (result.status === "success") {
    const isKermes = result.model === "FREE_ENTRY";
    const isReservation = result.model === "RESERVATION";

    return (
      <div className="w-full bg-emerald-50 border border-emerald-200 rounded-xl p-4 flex items-start gap-3">
        {isKermes ? (
          <Utensils className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
        ) : isReservation ? (
          <CalendarCheck className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
        ) : (
          <Mail className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
        )}
        <div className="flex-1">
          <p className="text-emerald-700 font-bold text-sm">{result.message}</p>
          <p className="text-emerald-600 text-xs mt-1">
            Notificación en camino a {buyerEmail}. Actualizando vista...
          </p>
        </div>
      </div>
    );
  }

  // FEEDBACK CARTEL AMARILLO (INCIDENCIA CORREO SMTP)
  if (result.status === "email_failed") {
    return (
      <div className="w-full bg-amber-50 border border-amber-200 rounded-xl p-4 flex items-start gap-3">
        <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
        <div className="flex-1">
          <p className="text-amber-700 font-bold text-sm">{result.message}</p>
          {result.emailError && (
            <p className="text-amber-700 text-xs mt-1.5 font-mono bg-white p-2 rounded border border-amber-200 break-all">
              Error SMTP: {result.emailError}
            </p>
          )}
          <p className="text-amber-600 text-xs mt-2">
            El pago quedó registrado. Se reintentará el envío automáticamente.
          </p>
        </div>
      </div>
    );
  }

  if (result.status === "already_confirmed") {
    return (
      <div className="w-full bg-blue-50 border border-blue-200 rounded-xl p-4 flex items-center gap-3">
        <CheckCircle2 className="w-5 h-5 text-blue-600 shrink-0" />
        <p className="text-blue-700 font-bold text-sm">Esta orden ya estaba confirmada. Recargando...</p>
      </div>
    );
  }

  if (result.status === "error") {
    return (
      <div className="flex flex-col gap-3">
        <div className="w-full bg-red-50 border border-red-200 rounded-xl p-4 flex items-start gap-3">
          <AlertTriangle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
          <div>
            <p className="text-red-700 font-bold text-sm">Error: {result.message}</p>
            <p className="text-red-600/80 text-xs mt-1">Verifica tu conexión e inténtalo de nuevo.</p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setResult({ status: "idle" })}
          className="w-full bg-white hover:bg-red-50 border border-red-200 text-red-600 font-bold uppercase tracking-widest py-2 text-xs rounded-xl transition-colors"
        >
          Reintentar
        </button>
      </div>
    );
  }

  // Estado idle — botón normal
  return (
    <button
      type="button"
      onClick={handleConfirm}
      className="w-full bg-[#1D5BFF] hover:bg-[#1749D6] text-white font-bold uppercase tracking-widest py-3 text-xs flex items-center justify-center gap-2 transition-colors shadow-sm min-h-[44px] rounded-xl"
    >
      <CheckCircle2 className="w-4 h-4" />
      Confirmar Pago y Enviar QRs
    </button>
  );
}
