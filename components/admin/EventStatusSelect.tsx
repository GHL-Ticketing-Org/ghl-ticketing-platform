// components/admin/EventStatusSelect.tsx
"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";

const STATUS_STYLES: Record<string, string> = {
  DRAFT: "bg-slate-100 text-slate-600 border-slate-200",
  PUBLISHED: "bg-emerald-50 text-emerald-700 border-emerald-200",
  SOLD_OUT: "bg-amber-50 text-amber-700 border-amber-200",
  FINISHED: "bg-blue-50 text-blue-700 border-blue-200",
  CANCELLED: "bg-rose-50 text-rose-600 border-rose-200",
};

const STATUS_LABELS: Record<string, string> = {
  DRAFT: "Borrador",
  PUBLISHED: "Publicado",
  SOLD_OUT: "Agotado",
  FINISHED: "Finalizado",
  CANCELLED: "Cancelado",
};

export default function EventStatusSelect({
  eventId,
  initialStatus,
  soldOut = false,
}: {
  eventId: string;
  initialStatus: string;
  /** Aforo completo: se muestra AGOTADO aunque el estado guardado sea PUBLISHED. */
  soldOut?: boolean;
}) {
  const router = useRouter();
  const [status, setStatus] = useState(initialStatus);
  const [loading, setLoading] = useState(false);

  if (soldOut) {
    return (
      <span
        className="inline-flex items-center gap-1.5 rounded-full border border-rose-200 bg-rose-50 px-3 py-1 text-[10px] font-bold uppercase tracking-wide text-rose-600"
        title="Aforo completo. Abre el evento para habilitar más entradas."
      >
        <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-rose-500" />
        Agotado
      </span>
    );
  }

  const handleChange = async (nextStatus: string) => {
    const previous = status;
    setStatus(nextStatus);
    setLoading(true);

    try {
      const res = await fetch("/api/admin/events", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ eventId, status: nextStatus }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) throw new Error(data?.error || "No se pudo cambiar el estado.");

      toast.success("Estado actualizado", {
        description: `El evento ahora está: ${STATUS_LABELS[nextStatus] ?? nextStatus}.`,
      });
      router.refresh();
    } catch (err: any) {
      setStatus(previous);
      toast.error(err?.message || "No se pudo cambiar el estado.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <select
      value={status}
      onChange={(event) => handleChange(event.target.value)}
      disabled={loading}
      className={`cursor-pointer rounded-full border px-3 py-1 text-[10px] font-bold uppercase tracking-wide outline-none transition-colors disabled:opacity-60 ${
        STATUS_STYLES[status] ?? STATUS_STYLES.DRAFT
      }`}
      aria-label="Cambiar estado del evento"
    >
      <option value="DRAFT">Borrador</option>
      <option value="PUBLISHED">Publicado</option>
      <option value="SOLD_OUT">Agotado</option>
      <option value="FINISHED">Finalizado</option>
      <option value="CANCELLED">Cancelado</option>
    </select>
  );
}
