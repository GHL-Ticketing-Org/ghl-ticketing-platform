// app/admin/resenas/page.tsx
import { prisma } from "@/lib/prisma";
import Link from "next/link";
import { ArrowLeft, Star, Pin, MessageSquare } from "lucide-react";
import ReviewActions from "@/components/admin/ReviewActions";

export const dynamic = "force-dynamic";

export default async function AdminResenasPage() {
  const reviews = await prisma.googleReview.findMany({
    orderBy: [
      { isPinned: "desc" },
      { createdAt: "desc" },
    ],
  });

  const pinnedCount = reviews.filter((r) => r.isPinned).length;
  const hiddenCount = reviews.filter((r) => r.isHidden).length;
  const visibleCount = reviews.filter((r) => !r.isHidden).length;

  return (
    <div className="p-4 sm:p-6 md:p-10 max-w-[1400px] mx-auto">
      {/* ── HEADER ──────────────────────────────────────────── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-8">
        <div>
          <Link
            href="/admin"
            className="text-xs font-bold text-slate-500 hover:text-[#1D5BFF] uppercase tracking-wider flex items-center gap-1.5 mb-3 transition-all duration-200"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> Volver al Panel
          </Link>
          <div className="flex items-center gap-3">
            <div className="bg-amber-50 border border-amber-200 p-2.5 rounded-xl">
              <Star className="w-6 h-6 text-amber-700" />
            </div>
            <div>
              <h1 className="text-3xl font-display font-black text-[#0B1938] uppercase tracking-tight">
                Gestión de Reseñas de Google
              </h1>
              <p className="text-slate-500 text-xs mt-0.5 font-medium">
                Control de reputación: fija los testimonios destacados y oculta comentarios no deseados.
              </p>
            </div>
          </div>
        </div>

        <ReviewActions mode="header" />
      </div>

      {/* ── KPIS RESEÑAS ────────────────────────────────────── */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-8">
        <div className="bg-white border border-gray-200 border-t-2 border-t-emerald-500 p-4 rounded-2xl shadow-sm">
          <p className="text-slate-500 font-bold uppercase tracking-widest text-[10px]">Visibles al Público</p>
          <p className="text-3xl font-display font-black text-[#0B1938] mt-1">{visibleCount}</p>
        </div>

        <div className="bg-white border border-gray-200 border-t-2 border-t-amber-500 p-4 rounded-2xl shadow-sm">
          <p className="text-slate-500 font-bold uppercase tracking-widest text-[10px]">Fijadas / Destacadas</p>
          <p className="text-3xl font-display font-black text-amber-700 mt-1">{pinnedCount}</p>
        </div>

        <div className="bg-white border border-gray-200 border-t-2 border-t-rose-500 p-4 rounded-2xl shadow-sm">
          <p className="text-slate-500 font-bold uppercase tracking-widest text-[10px]">Ocultas / Filtradas</p>
          <p className="text-3xl font-display font-black text-rose-600 mt-1">{hiddenCount}</p>
        </div>
      </div>

      {/* ── LISTA DE RESEÑAS ─────────────────────────────────── */}
      <div className="bg-white border border-gray-200 rounded-3xl overflow-hidden shadow-sm">
        <div className="p-4 sm:p-5 border-b border-gray-200 flex items-center justify-between">
          <h2 className="text-xs font-bold text-slate-500 uppercase tracking-widest">
            Todas las Reseñas ({reviews.length})
          </h2>
        </div>

        {reviews.length === 0 ? (
          <div className="p-12 text-center text-slate-500 space-y-3">
            <MessageSquare className="w-10 h-10 mx-auto text-slate-300" />
            <p className="text-sm font-medium">No hay reseñas registradas aún.</p>
            <p className="text-xs text-slate-400 max-w-sm mx-auto">
              Utiliza el botón superior &quot;Sincronizar con Google&quot; para importar reseñas automáticamente de Google Maps o crea una manualmente.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-gray-100">
            {reviews.map((r) => (
              <div
                key={r.id}
                className={`p-5 transition-all duration-200 flex flex-col md:flex-row md:items-center justify-between gap-4 ${
                  r.isHidden
                    ? "bg-rose-50/50 opacity-70"
                    : r.isPinned
                    ? "bg-amber-50/50 border-l-4 border-amber-400"
                    : "hover:bg-gray-50"
                }`}
              >
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 mb-1.5 flex-wrap">
                    <span className="font-bold text-[#0B1938] text-sm">{r.author}</span>
                    <span className="text-slate-400 text-xs">• {r.time || "Google Maps"}</span>
                    <div className="flex items-center gap-0.5 text-amber-400 ml-2">
                      {Array.from({ length: 5 }).map((_, i) => (
                        <Star
                          key={i}
                          className={`w-3.5 h-3.5 ${
                            i < r.rating ? "fill-amber-400 text-amber-400" : "text-gray-300"
                          }`}
                        />
                      ))}
                    </div>
                    {r.isPinned && (
                      <span className="bg-amber-50 text-amber-700 border border-amber-200 text-[9px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full flex items-center gap-1">
                        <Pin className="w-2.5 h-2.5" /> Fijada
                      </span>
                    )}
                    {r.isHidden && (
                      <span className="bg-rose-50 text-rose-600 border border-rose-200 text-[9px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full">
                        Oculta
                      </span>
                    )}
                  </div>

                  <p className="text-xs sm:text-sm text-slate-600 leading-relaxed max-w-3xl">
                    &ldquo;{r.text}&rdquo;
                  </p>
                </div>

                <div className="shrink-0 flex items-center gap-2">
                  <ReviewActions mode="item" reviewId={r.id} isPinned={r.isPinned} isHidden={r.isHidden} />
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
