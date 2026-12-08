// components/galeria/EmptyState.tsx
import Link from "next/link";
import { CalendarDays, Images, X } from "lucide-react";

interface EmptyStateProps {
  categoryLabel: string;
  message: string;
  variant?: "dark" | "light";
  onClose?: () => void;
}

export default function EmptyState({
  categoryLabel,
  message,
  variant = "dark",
  onClose,
}: EmptyStateProps) {
  const isLight = variant === "light";

  return (
    <div
      className={`relative overflow-hidden rounded-3xl border px-6 py-14 text-center sm:py-20 ${
        isLight
          ? "border-gray-200 bg-[#F4F6F8]"
          : "border-white/10 bg-white/[0.03]"
      }`}
    >
      <div className="absolute -top-24 left-1/2 h-48 w-48 -translate-x-1/2 rounded-full bg-[#C5A059]/15 blur-3xl" />

      <div
        className={`relative mx-auto flex h-20 w-20 items-center justify-center rounded-full border ${
          isLight
            ? "border-[#0F4C81]/10 bg-white shadow-sm"
            : "border-white/10 bg-white/[0.04]"
        }`}
      >
        <Images className="h-9 w-9 text-[#C5A059]" />
      </div>

      <p className="relative mt-6 text-[10px] font-black uppercase tracking-[0.35em] text-[#C5A059]">
        Galería {categoryLabel}
      </p>
      <h2
        className={`relative mx-auto mt-3 max-w-xl font-display text-2xl font-black uppercase tracking-tight sm:text-3xl ${
          isLight ? "text-[#0F4C81]" : "text-white"
        }`}
      >
        Próximamente
      </h2>
      <p
        className={`relative mx-auto mt-4 max-w-md text-sm leading-relaxed ${
          isLight ? "text-gray-500" : "text-slate-400"
        }`}
      >
        {message}
      </p>

      <div className="relative mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
        <Link
          href="/eventos"
          className={`inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl px-6 py-3 text-xs font-black uppercase tracking-widest transition-colors ${
            isLight
              ? "bg-[#0F4C81] text-white hover:bg-[#C5A059] hover:text-[#0A1F2E]"
              : "bg-[#C5A059] text-[#0A1F2E] hover:bg-white"
          }`}
        >
          <CalendarDays className="h-4 w-4" /> Ver eventos
        </Link>

        {isLight && onClose ? (
          <button
            type="button"
            onClick={onClose}
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-gray-300 bg-white px-6 py-3 text-xs font-black uppercase tracking-widest text-[#0F4C81] transition-colors hover:border-[#0F4C81] hover:bg-[#0F4C81] hover:text-white"
          >
            <X className="h-4 w-4" /> Volver al Home
          </button>
        ) : (
          <Link
            href="/"
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-white/15 px-6 py-3 text-xs font-black uppercase tracking-widest text-slate-200 transition-colors hover:border-white/40 hover:text-white"
          >
            Volver al inicio
          </Link>
        )}
      </div>
    </div>
  );
}
