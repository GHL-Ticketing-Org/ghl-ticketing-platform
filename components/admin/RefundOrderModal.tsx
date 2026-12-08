// components/admin/RefundOrderModal.tsx
"use client";

import { useState, useTransition } from "react";
import { Ban, AlertTriangle, X, Loader2 } from "lucide-react";
import { cancelOrder } from "@/app/actions/order";
import { useRouter } from "next/navigation";

interface Props {
  orderId: string;
  orderCode: string;
  orderTotal: number;
  backPath: string; // donde redirigir tras anular
}

export default function RefundOrderModal({ orderId, orderCode, orderTotal, backPath }: Props) {
  const [open, setOpen]       = useState(false);
  const [reason, setReason]   = useState("");
  const [error, setError]     = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const router = useRouter();

  function handleOpen()  { setOpen(true);  setError(null); setReason(""); }
  function handleClose() { if (!isPending) { setOpen(false); setError(null); } }

  function handleConfirm() {
    if (!reason.trim()) { setError("Debes ingresar una razón para el reembolso."); return; }
    setError(null);
    startTransition(async () => {
      const result = await cancelOrder(orderId, reason.trim());
      if (result.success) {
        setOpen(false);
        router.push(backPath);
        router.refresh();
      } else {
        setError(result.error ?? "Error inesperado. Intenta de nuevo.");
      }
    });
  }

  return (
    <>
      {/* Botón disparador */}
      <button
        type="button"
        onClick={handleOpen}
        className="w-full flex items-center justify-center gap-2 bg-red-50 hover:bg-red-100 border border-red-200 text-red-600 font-bold text-xs uppercase tracking-widest py-3 rounded-xl transition-colors min-h-[44px]"
      >
        <Ban className="w-4 h-4" /> Anular Orden y Reembolsar
      </button>

      {/* Modal overlay */}
      {open && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center bg-black/40 p-4 backdrop-blur-md"
          onClick={(e) => { if (e.target === e.currentTarget) handleClose(); }}
        >
          <div className="bg-white border border-gray-200 rounded-2xl shadow-xl w-full max-w-md p-6 animate-in zoom-in-95 duration-150">
            {/* Header */}
            <div className="flex items-start justify-between mb-5">
              <div className="flex items-center gap-3">
                <div className="bg-red-50 border border-red-200 p-2.5 rounded-xl">
                  <AlertTriangle className="w-6 h-6 text-red-600" />
                </div>
                <div>
                  <h3 className="text-lg font-display font-black text-[#0B1938] uppercase tracking-tight">
                    Anular Orden
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5 font-medium">
                    Esta acción no se puede deshacer
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={handleClose}
                disabled={isPending}
                className="text-slate-400 hover:text-slate-700 transition-colors p-1"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Info orden */}
            <div className="bg-gray-50 border border-gray-200 rounded-xl p-4 mb-5">
              <div className="flex justify-between items-center">
                <div>
                  <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Orden</p>
                  <p className="font-mono font-black text-[#1D5BFF] text-sm">{orderCode}</p>
                </div>
                <div className="text-right">
                  <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Total a reembolsar</p>
                  <p className="font-display font-black text-[#0B1938] text-xl">
                    S/ {orderTotal.toFixed(2)}
                  </p>
                </div>
              </div>
            </div>

            {/* Consecuencias */}
            <div className="bg-red-50 border border-red-200 rounded-xl p-3 mb-5">
              <p className="text-xs font-bold text-red-700 mb-2 uppercase tracking-widest">Consecuencias:</p>
              <ul className="text-xs text-red-600/90 space-y-1 list-disc list-inside">
                <li>La orden pasará a estado <strong>REEMBOLSADA</strong></li>
                <li>Todos los tickets activos serán <strong>CANCELADOS</strong></li>
                <li>El stock de las zonas será <strong>devuelto automáticamente</strong></li>
                <li>Se registrará en el <strong>Log de Auditoría</strong></li>
              </ul>
            </div>

            {/* Campo de razón */}
            <div className="mb-5">
              <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-widest mb-2">
                Razón del Reembolso <span className="text-red-600">*</span>
              </label>
              <textarea
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Ej. Cliente solicitó cancelación por motivos personales…"
                rows={3}
                disabled={isPending}
                className="w-full bg-white border border-gray-200 focus:border-red-300 focus:ring-2 focus:ring-red-200/50 focus:outline-none px-3 py-2.5 text-slate-800 text-sm rounded-xl resize-none placeholder:text-slate-400 disabled:opacity-50 transition-colors"
              />
              {error && (
                <p className="text-red-600 text-xs mt-1.5 font-medium">{error}</p>
              )}
            </div>

            {/* Botones */}
            <div className="flex gap-3">
              <button
                type="button"
                onClick={handleClose}
                disabled={isPending}
                className="flex-1 bg-white hover:bg-gray-50 border border-gray-200 text-slate-600 font-bold text-xs uppercase tracking-widest py-3 rounded-xl transition-colors disabled:opacity-50"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleConfirm}
                disabled={isPending || !reason.trim()}
                className="flex-1 bg-red-600 hover:bg-red-500 disabled:bg-red-900/50 disabled:opacity-50 text-white font-black text-xs uppercase tracking-widest py-3 rounded-xl transition-all flex items-center justify-center gap-2"
              >
                {isPending ? (
                  <><Loader2 className="w-4 h-4 animate-spin" /> Procesando...</>
                ) : (
                  <><Ban className="w-4 h-4" /> Confirmar Anulación</>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
