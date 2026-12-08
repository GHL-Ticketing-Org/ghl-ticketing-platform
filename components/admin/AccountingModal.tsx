// components/admin/AccountingModal.tsx
"use client";

import { useState } from "react";
import { createPortal } from "react-dom";
import { X, Send, Upload, CheckCircle2 } from "lucide-react";
import { sendToAccounting } from "@/app/actions/accounting";

interface AccountingModalProps {
  order: {
    id: string;
    code: string;
    buyerName: string;
    buyerDocument: string;
    total: number;
    eventTitle: string;
  };
}

export default function AccountingModal({ order }: AccountingModalProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSuccess, setIsSuccess] = useState(false); // <-- NUEVO ESTADO
  const [error, setError] = useState<string | null>(null); // <-- NUEVO ESTADO
  const [fileName, setFileName] = useState("");

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      setFileName(e.target.files[0].name);
    }
  };

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setIsSubmitting(true);
    setError(null);
    
    const formData = new FormData(e.currentTarget);
    const result = await sendToAccounting(formData);
    
    setIsSubmitting(false);
    
    if (result.success) {
      setIsSuccess(true); // Mostramos la pantalla de éxito
    } else {
      setError(result.error || "Error al enviar el correo.");
    }
  };

  const handleClose = () => {
    setIsOpen(false);
    // Reseteamos todo después de cerrar (con un pequeño delay para la animación)
    setTimeout(() => {
      setIsSuccess(false);
      setFileName("");
      setError(null);
    }, 300);
  };

  return (
    <>
      <button 
        onClick={() => setIsOpen(true)}
        className="w-full bg-white hover:bg-blue-50 border border-[#1D5BFF]/30 text-[#1D5BFF] font-bold uppercase tracking-widest py-3 text-xs flex items-center justify-center gap-2 transition-colors rounded-xl"
      >
        <Send className="w-4 h-4" /> Solicitar Validación a Contabilidad
      </button>

      {isOpen && createPortal(
        <div className="fixed inset-0 z-[99999] flex items-center justify-center bg-black/40 p-4 backdrop-blur-md">
          <div className="bg-white w-full max-w-lg rounded-2xl shadow-xl border border-gray-200 overflow-hidden">

            <div className="bg-[#0B1938] px-6 py-4 flex justify-between items-center">
              <h2 className="text-white font-display font-black uppercase tracking-wide">
                {isSuccess ? "Correo Enviado" : "Enviar a Contabilidad"}
              </h2>
              <button onClick={handleClose} className="text-white/60 hover:text-white transition-colors"><X className="w-5 h-5" /></button>
            </div>

            {isSuccess ? (
              /* PANTALLA DE ÉXITO */
              <div className="p-8 flex flex-col items-center justify-center text-center">
                <div className="w-20 h-20 bg-emerald-50 rounded-full flex items-center justify-center mb-6">
                  <CheckCircle2 className="w-10 h-10 text-emerald-600" />
                </div>
                <h3 className="text-2xl font-display font-black text-[#0B1938] uppercase mb-2">¡Correo Enviado!</h3>
                <p className="text-slate-500 mb-8 text-sm">El equipo de contabilidad ha recibido los datos y el voucher de la orden <strong>{order.code}</strong>.</p>
                <button onClick={handleClose} className="w-full bg-[#1D5BFF] hover:bg-[#1749D6] text-white font-bold uppercase tracking-widest py-3 text-xs transition-colors rounded-xl">
                  Entendido
                </button>
              </div>
            ) : (
              /* FORMULARIO */
              <form onSubmit={handleSubmit} className="p-6 space-y-4">
                <input type="hidden" name="orderId" value={order.id} />
                <input type="hidden" name="code" value={order.code} />

                {error && (
                  <div className="bg-red-50 border border-red-200 text-red-600 p-3 rounded-lg text-sm text-center">
                    {error}
                  </div>
                )}

                <div className="bg-gray-50 p-4 rounded-lg border border-gray-200 text-sm text-slate-600">
                  <p className="font-bold text-[#1D5BFF] mb-2">Mensaje a enviar:</p>
                  <p>Solicito validación del pago para la orden <strong>{order.code}</strong>.</p>
                  <ul className="list-disc pl-5 mt-2 text-slate-500">
                    <li><strong>Cliente:</strong> {order.buyerName}</li>
                    <li><strong>Documento:</strong> {order.buyerDocument}</li>
                    <li><strong>Evento:</strong> {order.eventTitle}</li>
                    <li><strong>Monto a validar:</strong> S/ {order.total.toFixed(2)}</li>
                  </ul>
                </div>

                <div>
                  <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-widest mb-2">Adjuntar Voucher de Pago (Obligatorio)</label>
                  <div className="relative border-2 border-dashed border-gray-300 hover:border-[#1D5BFF] transition-colors rounded-xl p-4 text-center cursor-pointer bg-white">
                    <input 
                      type="file" 
                      name="voucher" 
                      accept="image/*,application/pdf"
                      required
                      onChange={handleFileChange}
                      className="absolute inset-0 w-full h-full opacity-0 cursor-pointer" 
                    />
                    <Upload className="w-6 h-6 text-[#1D5BFF] mx-auto mb-2" />
                    <p className="text-sm text-slate-600 font-medium">{fileName || "Haz clic para subir el voucher"}</p>
                  </div>
                </div>

                <button 
                  type="submit" 
                  disabled={isSubmitting}
                  className="w-full bg-[#1D5BFF] hover:bg-[#1749D6] text-white font-bold uppercase tracking-widest py-3 text-xs flex items-center justify-center gap-2 transition-colors disabled:opacity-50 rounded-xl"
                >
                  {isSubmitting ? "Enviando..." : "Enviar Correo a Contabilidad"}
                </button>
              </form>
            )}
          </div>
        </div>,
        document.body
      )}
    </>
  );
}