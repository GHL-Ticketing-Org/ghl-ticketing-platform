// components/admin/SheetSyncStatusCard.tsx
"use client";

import { useState, useTransition } from "react";
import { FileSpreadsheet, RefreshCw, Loader2, CheckCircle2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";

interface Props {
  pending: number;
  synced: number;
  failed: number;
}

export default function SheetSyncStatusCard({ pending, synced, failed }: Props) {
  const [isPending, startTransition] = useTransition();
  const [feedback, setFeedback] = useState<string | null>(null);
  const router = useRouter();

  const handleSyncNow = () => {
    setFeedback(null);
    startTransition(async () => {
      try {
        const res = await fetch("/api/cron/retry-sheets");
        const data = await res.json();
        if (res.ok) {
          setFeedback(
            data.processed > 0
              ? `Procesados: ${data.synced} exitosos, ${data.failed} fallidos`
              : "La cola está limpia. Todo está sincronizado."
          );
          router.refresh();
        } else {
          setFeedback(data.error || "Error al sincronizar");
        }
      } catch (err: unknown) {
        setFeedback((err as Error)?.message || "Error de red");
      }
    });
  };

  return (
    <div className="flex flex-col justify-between gap-4 rounded-2xl border border-[#E2E8F0] bg-white p-4 shadow-[0_1px_2px_rgba(11,25,56,0.04)] md:flex-row md:items-center sm:p-5">
      <div className="flex items-center gap-3">
        <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-emerald-50 text-emerald-600">
          <FileSpreadsheet className="h-5 w-5" />
        </div>
        <div>
          <h3 className="text-[13px] font-bold text-[#0B1938]">
            Sincronización con Google Sheets
          </h3>
          <p className="text-[11px] text-slate-400">
            Cola de respaldo forense · automática cada 5 min
          </p>
          {feedback && (
            <p className="mt-1 flex items-center gap-1 text-[11px] font-medium text-emerald-600">
              <CheckCircle2 className="h-3.5 w-3.5" />
              {feedback}
            </p>
          )}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-1 text-[10px] font-semibold text-amber-700">
          <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
          {pending} pendientes
        </span>
        <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[10px] font-semibold text-emerald-700">
          <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
          {synced} exitosos
        </span>
        <span className="inline-flex items-center gap-1.5 rounded-full border border-rose-200 bg-rose-50 px-2.5 py-1 text-[10px] font-semibold text-rose-600">
          <span className="h-1.5 w-1.5 rounded-full bg-rose-500" />
          {failed} fallidos
        </span>

        <Button
          onClick={handleSyncNow}
          disabled={isPending}
          size="sm"
          className="h-9 gap-2 rounded-xl px-3 text-[11px] font-semibold"
        >
          {isPending ? (
            <>
              <Loader2 className="h-3.5 w-3.5 animate-spin" /> Sincronizando...
            </>
          ) : (
            <>
              <RefreshCw className="h-3.5 w-3.5" /> Sincronizar Ahora
            </>
          )}
        </Button>
      </div>
    </div>
  );
}
