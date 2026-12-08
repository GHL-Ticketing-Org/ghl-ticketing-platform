// components/admin/ReviewActions.tsx
"use client";

import { useState, useTransition } from "react";
import {
  Pin,
  Eye,
  EyeOff,
  RefreshCw,
  Plus,
  Loader2,
  X,
  Star,
} from "lucide-react";
import {
  toggleReviewPinned,
  toggleReviewHidden,
  syncGoogleReviewsFromApi,
  createManualReview,
} from "@/app/actions/cms";
import { useRouter } from "next/navigation";

interface Props {
  mode: "header" | "item";
  reviewId?: string;
  isPinned?: boolean;
  isHidden?: boolean;
}

export default function ReviewActions({ mode, reviewId, isPinned, isHidden }: Props) {
  const [isPending, startTransition] = useTransition();
  const [modalOpen, setModalOpen] = useState(false);
  const router = useRouter();

  if (mode === "item" && reviewId) {
    const handleTogglePin = () => {
      startTransition(async () => {
        await toggleReviewPinned(reviewId, !isPinned);
        router.refresh();
      });
    };

    const handleToggleHide = () => {
      startTransition(async () => {
        await toggleReviewHidden(reviewId, !isHidden);
        router.refresh();
      });
    };

    return (
      <div className="flex items-center gap-1.5">
        <button
          onClick={handleTogglePin}
          disabled={isPending}
          title={isPinned ? "Desfijar de la cabecera" : "Fijar como testimonio destacado"}
          className={`px-3 py-1.5 rounded-lg text-xs font-bold uppercase tracking-wider flex items-center gap-1.5 transition-colors border ${
            isPinned
              ? "bg-amber-50 text-amber-700 border-amber-200 hover:bg-amber-100"
              : "bg-white hover:bg-gray-50 text-slate-600 border-gray-200"
          }`}
        >
          <Pin className="w-3.5 h-3.5" />
          {isPinned ? "Fijada" : "Fijar"}
        </button>

        <button
          onClick={handleToggleHide}
          disabled={isPending}
          title={isHidden ? "Hacer visible en la web" : "Ocultar de la web pública"}
          className={`px-3 py-1.5 rounded-lg text-xs font-bold uppercase tracking-wider flex items-center gap-1.5 transition-colors border ${
            isHidden
              ? "bg-rose-50 text-rose-600 border-rose-200 hover:bg-rose-100"
              : "bg-white hover:bg-gray-50 text-slate-600 border-gray-200"
          }`}
        >
          {isHidden ? (
            <>
              <Eye className="w-3.5 h-3.5" /> Mostrar
            </>
          ) : (
            <>
              <EyeOff className="w-3.5 h-3.5" /> Ocultar
            </>
          )}
        </button>
      </div>
    );
  }

  // Modo Header: Sincronizar y Crear Manual
  const handleSync = () => {
    startTransition(async () => {
      const res = await syncGoogleReviewsFromApi();
      if (res.success) {
        alert(`Sincronización exitosa: ${res.count} reseñas procesadas.`);
        router.refresh();
      } else {
        alert(`Error al sincronizar: ${res.error}`);
      }
    });
  };

  const handleCreateSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    startTransition(async () => {
      const res = await createManualReview(formData);
      if (res.success) {
        setModalOpen(false);
        router.refresh();
      } else {
        alert(res.error || "Error al crear reseña");
      }
    });
  };

  return (
    <>
      <div className="flex items-center gap-3">
        <button
          onClick={handleSync}
          disabled={isPending}
          className="inline-flex items-center gap-2 bg-white hover:bg-gray-50 border border-gray-200 text-slate-600 px-4 py-2.5 rounded-xl text-xs font-bold uppercase tracking-wider transition-colors min-h-[40px]"
        >
          {isPending ? (
            <Loader2 className="w-4 h-4 animate-spin text-[#1D5BFF]" />
          ) : (
            <RefreshCw className="w-4 h-4 text-[#1D5BFF]" />
          )}
          Sincronizar con Google
        </button>

        <button
          onClick={() => setModalOpen(true)}
          className="inline-flex items-center gap-2 bg-[#1D5BFF] hover:bg-[#1749D6] text-white px-4 py-2.5 rounded-xl text-xs font-bold uppercase tracking-wider transition-colors min-h-[40px] shadow-sm"
        >
          <Plus className="w-4 h-4" /> Nueva Reseña
        </button>
      </div>

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-md">
          <div className="bg-white border border-gray-200 rounded-2xl w-full max-w-md p-6 shadow-xl">
            <div className="flex items-center justify-between mb-4 pb-3 border-b border-gray-200">
              <h3 className="font-display font-black text-[#0B1938] text-lg uppercase tracking-tight">
                Agregar Reseña Testimonial
              </h3>
              <button
                onClick={() => setModalOpen(false)}
                className="text-slate-400 hover:text-slate-700 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-1.5">
                  Nombre del Huésped / Cliente
                </label>
                <input
                  type="text"
                  name="author"
                  required
                  placeholder="Ej. Rodrigo Mendoza"
                  className="w-full bg-white border border-gray-200 px-3 py-2.5 text-slate-800 placeholder:text-slate-400 text-sm rounded-xl outline-none focus:border-[#1D5BFF] focus:ring-2 focus:ring-[#1D5BFF]/10 transition-colors"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-1.5">
                  Calificación (Estrellas)
                </label>
                <select
                  name="rating"
                  defaultValue="5"
                  className="w-full bg-white border border-gray-200 px-3 py-2.5 text-slate-800 text-sm rounded-xl outline-none focus:border-[#1D5BFF] focus:ring-2 focus:ring-[#1D5BFF]/10 transition-colors"
                >
                  <option value="5">⭐⭐⭐⭐⭐ (5 Estrellas)</option>
                  <option value="4">⭐⭐⭐⭐ (4 Estrellas)</option>
                  <option value="3">⭐⭐⭐ (3 Estrellas)</option>
                  <option value="2">⭐⭐ (2 Estrellas)</option>
                  <option value="1">⭐ (1 Estrella)</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-1.5">
                  Fecha o Antigüedad
                </label>
                <input
                  type="text"
                  name="time"
                  defaultValue="Hace 3 días"
                  className="w-full bg-white border border-gray-200 px-3 py-2.5 text-slate-800 text-sm rounded-xl outline-none focus:border-[#1D5BFF] focus:ring-2 focus:ring-[#1D5BFF]/10 transition-colors"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-1.5">
                  Comentario / Opinión
                </label>
                <textarea
                  name="text"
                  required
                  rows={4}
                  placeholder="Escribe la experiencia del cliente..."
                  className="w-full bg-white border border-gray-200 px-3 py-2.5 text-slate-800 placeholder:text-slate-400 text-sm rounded-xl outline-none focus:border-[#1D5BFF] focus:ring-2 focus:ring-[#1D5BFF]/10 transition-colors resize-none"
                />
              </div>

              <div className="flex gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="flex-1 bg-white hover:bg-gray-50 border border-gray-200 text-slate-600 py-3 rounded-xl text-xs font-bold uppercase tracking-wider transition-colors"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={isPending}
                  className="flex-1 bg-[#1D5BFF] hover:bg-[#1749D6] text-white py-3 rounded-xl text-xs font-black uppercase tracking-wider transition-colors disabled:opacity-50"
                >
                  {isPending ? "Guardando..." : "Publicar"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
