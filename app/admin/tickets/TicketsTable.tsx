// app/admin/tickets/TicketsTable.tsx
"use client";

import { useMemo, useState } from "react";
import { format } from "date-fns";
import { es } from "date-fns/locale";
import { Search } from "lucide-react";

export interface AdminTicketRow {
  id: string;
  code: string;
  ownerName: string;
  zoneName: string;
  status: string;
  scannedAt: string | null;
}

const statusClasses: Record<string, string> = {
  VALID: "bg-emerald-50 text-emerald-700 border-emerald-200",
  USED: "bg-amber-50 text-amber-700 border-amber-200",
};

const statusLabel: Record<string, string> = {
  VALID: "VÁLIDO",
  USED: "USADO",
};

function formatScannedAt(value: string | null) {
  if (!value) return null;
  return format(new Date(value), "dd MMM yyyy, HH:mm", { locale: es });
}

export default function TicketsTable({ tickets }: { tickets: AdminTicketRow[] }) {
  const [query, setQuery] = useState("");

  const filtered = useMemo(() => {
    const term = query.trim().toLowerCase();
    if (!term) return tickets;
    return tickets.filter((ticket) => ticket.code.toLowerCase().includes(term));
  }, [tickets, query]);

  return (
    <>
      <div className="mb-6 sm:mb-10 flex flex-col sm:flex-row justify-between sm:items-end gap-4">
        <div>
          <h1 className="text-3xl sm:text-4xl font-display font-black text-[#0B1938] uppercase tracking-tight">
            Auditoría de Tickets
          </h1>
          <p className="text-slate-500 text-xs sm:text-sm mt-1 font-medium">
            Últimos escaneos y accesos registrados en la puerta.
          </p>
        </div>
        <div className="relative w-full sm:w-72">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar por código..."
            aria-label="Buscar ticket por código"
            className="w-full bg-white border border-gray-200 rounded-xl pl-10 pr-4 py-2.5 text-xs sm:text-sm text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-[#1D5BFF] focus:ring-2 focus:ring-[#1D5BFF]/10 transition-all duration-200"
          />
        </div>
      </div>

      <div className="bg-white border border-gray-200 rounded-3xl overflow-hidden shadow-sm">
        {/* VISTA MÓVIL (<md / 375px) */}
        <div className="md:hidden divide-y divide-gray-100">
          {filtered.map((ticket) => (
            <div key={ticket.id} className="p-4 flex flex-col gap-2">
              <div className="flex justify-between items-start gap-2">
                <div>
                  <span className="font-mono text-xs font-bold text-slate-700 bg-gray-50 px-2 py-0.5 rounded border border-gray-200">
                    {ticket.code}
                  </span>
                  <p className="font-bold text-[#0B1938] text-sm mt-1">{ticket.ownerName}</p>
                  <p className="text-[11px] text-[#1D5BFF] font-bold uppercase tracking-wider">
                    Zona: {ticket.zoneName}
                  </p>
                </div>
                <span className={`px-2.5 py-1 text-[10px] font-bold rounded uppercase tracking-wider shrink-0 border ${
                  statusClasses[ticket.status] ?? "bg-red-50 text-red-600 border-red-200"
                }`}>
                  {statusLabel[ticket.status] ?? "CANCELADO"}
                </span>
              </div>
              <p className="text-[11px] text-slate-500">
                {ticket.scannedAt ? `Escaneado: ${formatScannedAt(ticket.scannedAt)}` : 'Sin escanear aún'}
              </p>
            </div>
          ))}
          {filtered.length === 0 && (
            <div className="p-8 text-center text-slate-500 text-sm font-medium">
              {tickets.length === 0 ? "No hay tickets registrados aún." : "No se encontraron tickets con ese código."}
            </div>
          )}
        </div>

        {/* VISTA DESKTOP (>=md) */}
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-gray-50 text-slate-500 text-[10px] uppercase tracking-widest border-b border-gray-200">
                <th className="p-5 font-bold">Código</th>
                <th className="p-5 font-bold">Titular</th>
                <th className="p-5 font-bold">Zona</th>
                <th className="p-5 font-bold">Estado</th>
                <th className="p-5 font-bold">Escaneado el</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {filtered.map((ticket) => (
                <tr key={ticket.id} className="hover:bg-gray-50 transition-all duration-200">
                  <td className="p-5 font-mono text-sm text-slate-700">{ticket.code}</td>
                  <td className="p-5">
                    <p className="font-bold text-[#0B1938] text-sm">{ticket.ownerName}</p>
                  </td>
                  <td className="p-5 text-sm text-slate-600">{ticket.zoneName}</td>
                  <td className="p-5">
                    <span className={`px-3 py-1 rounded-full text-[10px] font-bold border ${
                      statusClasses[ticket.status] ?? "bg-red-50 text-red-600 border-red-200"
                    }`}>
                      {statusLabel[ticket.status] ?? "CANCELADO"}
                    </span>
                  </td>
                  <td className="p-5 text-slate-500 text-sm font-medium">
                    {formatScannedAt(ticket.scannedAt) ?? '-'}
                  </td>
                </tr>
              ))}
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={5} className="p-10 text-center text-slate-500 text-sm font-medium">
                    {tickets.length === 0 ? "No hay tickets registrados aún." : "No se encontraron tickets con ese código."}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}
