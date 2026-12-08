// components/admin/FinalBalanceButton.tsx
// ============================================================
// COBRO DEL SALDO FINAL (PAGO PARCIAL) EN PUERTA
//
// Al confirmar:
//  + amountPaid pasa al total real de la orden,
//  + la orden queda PAID,
//  + se reenvían los enlaces de los tickets/QRs ya emitidos.
// ============================================================
"use client";

import { useState } from "react";
import { CheckCircle2, Loader2, AlertTriangle, QrCode } from "lucide-react";
import { confirmFinalBalance } from "@/app/actions/confirm";

interface FinalBalanceButtonProps {
  orderId: string;
  orderCode: string;
  pendingBalance: number;
  buyerEmail?: string;
}

type ResultState =
  | { status: "idle" }
  | { status: "loading" }
  | { status: "success"; message: string }
  | { status: "error"; message: string };

export default function FinalBalanceButton({
  orderId,
  orderCode,
  pendingBalance,
  buyerEmail,
}: FinalBalanceButtonProps) {
  const [result, setResult] = useState<ResultState>({ status: "idle" });

  const handleConfirm = async () => {
    if (result.status === "loading") return;
    setResult({ status: "loading" });

    try {
      const formData = new FormData();
      formData.set("orderId", orderId);
      formData.set("code", orderCode);

      const res = await confirmFinalBalance(formData);

      if ("success" in res && res.success) {
        if (res.alreadyConfirmed) {
          setResult({
            status: "success",
            message: "Esta orden ya estaba pagada en su totalidad.",
          });
        } else {
          setResult({
            status: "success",
            message:
              res.notificationQueued || res.emailSent
                ? "Saldo cobrado. La orden quedó pagada y los QRs van en camino al cliente."
                : "Saldo cobrado y orden pagada. El correo no pudo enviarse; se reintentará.",
          });
        }
        setTimeout(() => window.location.reload(), 2200);
      } else {
        setResult({
          status: "error",
          message:
            ("error" in res && res.error) ||
            "Error inesperado al cobrar el saldo final.",
        });
      }
    } catch (err: any) {
      setResult({
        status: "error",
        message: err?.message || "Error al conectar con el servidor.",
      });
    }
  };

  if (result.status === "loading") {
    return (
      <div className="w-full flex flex-col items-center gap-3 py-4">
        <Loader2 className="w-8 h-8 text-[#1D5BFF] animate-spin" />
        <div className="text-center">
          <p className="text-[#0B1938] font-bold text-sm">Registrando saldo final...</p>
          <p className="text-slate-500 text-xs mt-1">
            Marcando la orden como pagada y reenviando los QRs al cliente. Por favor espera...
          </p>
        </div>
      </div>
    );
  }

  if (result.status === "success") {
    return (
      <div className="w-full bg-emerald-50 border border-emerald-200 rounded-xl p-4 flex items-start gap-3">
        <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
        <div className="flex-1">
          <p className="text-emerald-700 font-bold text-sm">{result.message}</p>
          {buyerEmail && (
            <p className="text-emerald-600 text-xs mt-1">
              Notificación enviada a {buyerEmail}. Actualizando vista...
            </p>
          )}
        </div>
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
            <p className="text-red-600/80 text-xs mt-1">
              Verifica tu conexión e inténtalo de nuevo.
            </p>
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

  return (
    <button
      type="button"
      onClick={handleConfirm}
      className="w-full bg-[#25D366] hover:bg-[#1EBE5D] text-white font-black uppercase tracking-widest py-4 text-xs flex items-center justify-center gap-2 transition-colors shadow-sm min-h-[48px] rounded-xl"
    >
      <QrCode className="w-4 h-4" />
      Cobrar saldo S/ {pendingBalance.toFixed(2)} y marcar pagada
    </button>
  );
}
