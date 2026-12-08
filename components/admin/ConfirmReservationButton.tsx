// components/admin/ConfirmReservationButton.tsx
// ============================================================
// CONFIRMAR RESERVA (SIN COBRO ONLINE)
//
// Para órdenes con accessModel "RESERVATION" o plan "EVENT"
// (pago 100% en puerta). El cliente no ha pagado nada:
//  + deja la orden en PENDING_BALANCE con amountPaid 0,
//  + envía el correo y el WhatsApp de "Reserva confirmada",
//  + habilita el Respaldo Manual para reenviar el pase.
// ============================================================
"use client";

import { useState } from "react";
import { CheckCircle2, CalendarCheck } from "lucide-react";
import { confirmReservation } from "@/app/actions/confirm";

type ResultState =
  | { status: "idle" }
  | { status: "loading" }
  | { status: "success"; message: string }
  | { status: "already" }
  | { status: "error"; message: string };

interface ConfirmReservationButtonProps {
  orderId: string;
  orderCode: string;
  buyerEmail: string;
}

export default function ConfirmReservationButton({
  orderId,
  orderCode,
  buyerEmail,
}: ConfirmReservationButtonProps) {
  const [result, setResult] = useState<ResultState>({ status: "idle" });

  const handleConfirm = async () => {
    if (result.status === "loading") return;
    setResult({ status: "loading" });

    try {
      const formData = new FormData();
      formData.set("orderId", orderId);
      formData.set("code", orderCode);

      const res = await confirmReservation(formData);

      if ("success" in res && res.success) {
        if (res.alreadyConfirmed) {
          setResult({ status: "already" });
          setTimeout(() => window.location.reload(), 1500);
          return;
        }

        setResult({
          status: "success",
          message:
            res.notificationQueued || res.emailSent
              ? `Reserva confirmada. El pase va en camino a ${buyerEmail}.`
              : "Reserva confirmada, pero el correo no pudo enviarse. Usa el Respaldo Manual.",
        });
        setTimeout(() => window.location.reload(), 2500);
        return;
      }

      setResult({
        status: "error",
        message:
          ("error" in res && res.error) ||
          "No se pudo confirmar la reserva. Inténtalo de nuevo.",
      });
    } catch (error) {
      setResult({
        status: "error",
        message:
          error instanceof Error
            ? error.message
            : "Error inesperado al confirmar la reserva.",
      });
    }
  };

  if (result.status === "loading") {
    return (
      <div className="rounded-xl border border-[#1D5BFF]/20 bg-[#1D5BFF]/5 p-4 text-center">
        <p className="text-sm font-bold text-[#0B1938]">Confirmando reserva...</p>
        <p className="mt-1 text-xs text-slate-500">
          Generando el pase y enviando el correo al cliente. Espera un momento.
        </p>
      </div>
    );
  }

  if (result.status === "success") {
    return (
      <div className="flex items-start gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4">
        <CheckCircle2 className="w-5 h-5 shrink-0 text-emerald-600" />
        <div className="flex-1">
          <p className="text-sm font-bold text-emerald-700">{result.message}</p>
          <p className="mt-1 text-xs text-emerald-600">
            El Respaldo Manual ya está habilitado. Actualizando vista...
          </p>
        </div>
      </div>
    );
  }

  if (result.status === "already") {
    return (
      <div className="flex items-center gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4">
        <CheckCircle2 className="w-5 h-5 shrink-0 text-emerald-600" />
        <p className="text-sm font-bold text-emerald-700">
          Esta reserva ya estaba confirmada.
        </p>
      </div>
    );
  }

  if (result.status === "error") {
    return (
      <div className="rounded-xl border border-red-200 bg-red-50 p-4">
        <p className="text-sm font-bold text-red-700">{result.message}</p>
        <button
          type="button"
          onClick={() => setResult({ status: "idle" })}
          className="mt-2 w-full rounded-xl border border-red-200 bg-white py-2 text-xs font-bold uppercase tracking-widest text-red-600 transition-colors hover:bg-red-50"
        >
          Reintentar
        </button>
      </div>
    );
  }

  return (
    <button
      type="button"
      onClick={handleConfirm}
      className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-[#C5A059] py-3 text-xs font-bold uppercase tracking-widest text-white shadow-sm transition-colors hover:bg-[#B08B3F]"
    >
      <CalendarCheck className="w-4 h-4" />
      Confirmar Reserva y Enviar Pase
    </button>
  );
}
