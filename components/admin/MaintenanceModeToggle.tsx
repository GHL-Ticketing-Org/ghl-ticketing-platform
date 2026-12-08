// components/admin/MaintenanceModeToggle.tsx
"use client";

import { useState, useTransition } from "react";
import { AlertTriangle, Loader2 } from "lucide-react";
import { toggleMaintenanceMode } from "@/app/actions/admin";

interface Props {
  eventId: string;
  initialValue: boolean;
}

export default function MaintenanceModeToggle({ eventId, initialValue }: Props) {
  const [enabled, setEnabled] = useState(initialValue);
  const [isPending, startTransition] = useTransition();

  const handleToggle = () => {
    const nextVal = !enabled;
    setEnabled(nextVal); // Optimistic UI
    startTransition(async () => {
      try {
        await toggleMaintenanceMode(eventId, nextVal);
      } catch {
        setEnabled(!nextVal); // Rollback si falla
        alert("Error al actualizar el modo mantenimiento");
      }
    });
  };

  return (
    <div className="flex flex-col gap-4 rounded-2xl border border-amber-200 bg-white p-5 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex items-start gap-3">
        <div className="mt-0.5 rounded-xl border border-amber-200 bg-amber-50 p-2.5">
          <AlertTriangle className="h-5 w-5 text-amber-600" />
        </div>
        <div>
          <div className="flex items-center gap-2">
            <h4 className="text-sm font-display font-black uppercase tracking-wider text-[#0B1938]">
              Modo Mantenimiento
            </h4>
            {enabled ? (
              <span className="animate-pulse rounded-full border border-red-200 bg-red-50 px-2 py-0.5 text-[9px] font-black uppercase tracking-widest text-red-600">
                Activo
              </span>
            ) : (
              <span className="rounded-full border border-gray-200 bg-slate-50 px-2 py-0.5 text-[9px] font-black uppercase tracking-widest text-slate-500">
                Inactivo
              </span>
            )}
          </div>
          <p className="mt-1 max-w-lg text-xs leading-relaxed text-slate-500">
            Al activar el modo mantenimiento, se suspenden de inmediato las ventas del evento, el botón de compra queda oculto y el público verá un cartel de &quot;Próximamente&quot;.
          </p>
        </div>
      </div>

      <div className="flex items-center gap-3 self-end sm:self-center">
        <input type="hidden" name="isMaintenanceMode" value={enabled ? "true" : "false"} />
        <button
          type="button"
          role="switch"
          aria-checked={enabled}
          onClick={handleToggle}
          disabled={isPending}
          className={`relative inline-flex h-7 w-14 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none focus:ring-2 focus:ring-[#1D5BFF] focus:ring-offset-2 disabled:opacity-50 ${
            enabled ? "bg-amber-500" : "bg-slate-300"
          }`}
        >
          <span className="sr-only">Activar o desactivar modo mantenimiento</span>
          <span
            className={`pointer-events-none inline-flex h-6 w-6 transform items-center justify-center rounded-full bg-white shadow-lg ring-0 transition duration-200 ease-in-out ${
              enabled ? "translate-x-7" : "translate-x-0"
            }`}
          >
            {isPending && <Loader2 className="h-3.5 w-3.5 animate-spin text-gray-600" />}
          </span>
        </button>
      </div>
    </div>
  );
}
