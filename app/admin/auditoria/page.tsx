// app/admin/auditoria/page.tsx
import { prisma } from "@/lib/prisma";
import Link from "next/link";
import {
  ArrowLeft,
  CheckCircle2,
  ScanLine,
  Utensils,
  Ban,
  Activity,
  ChevronLeft,
  ChevronRight,
  ShieldCheck,
  Filter,
} from "lucide-react";

export const dynamic = "force-dynamic";

const ACTION_OPTIONS = [
  { value: "", label: "Todas las acciones" },
  { value: "CONFIRM_PAYMENT", label: "Confirmación de Pago" },
  { value: "SCAN_TICKET", label: "Escaneo de Ticket" },
  { value: "DELIVER_PRODUCT", label: "Entrega de Producto" },
  { value: "REFUND_ORDER", label: "Reembolso de Orden" },
  { value: "CANCEL_ORDER", label: "Cancelación de Orden" },
];

function actionIcon(action: string) {
  switch (action) {
    case "CONFIRM_PAYMENT":
      return { icon: CheckCircle2, color: "text-emerald-700", bg: "bg-emerald-50" };
    case "SCAN_TICKET":
      return { icon: ScanLine, color: "text-blue-700", bg: "bg-blue-50" };
    case "DELIVER_PRODUCT":
      return { icon: Utensils, color: "text-amber-700", bg: "bg-amber-50" };
    case "REFUND_ORDER":
    case "CANCEL_ORDER":
      return { icon: Ban, color: "text-rose-700", bg: "bg-rose-50" };
    default:
      return { icon: Activity, color: "text-slate-500", bg: "bg-slate-100" };
  }
}

function fmtAction(action: string): string {
  const map: Record<string, string> = {
    CONFIRM_PAYMENT: "Confirmación de Pago",
    SCAN_TICKET: "Escaneo de Ticket",
    DELIVER_PRODUCT: "Entrega de Producto",
    REFUND_ORDER: "Reembolso de Orden",
    CANCEL_ORDER: "Cancelación de Orden",
  };
  return map[action] ?? action;
}

function fmtDate(d: Date | string) {
  return new Date(d).toLocaleString("es-PE", {
    timeZone: "America/Lima",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

function short(id: string) {
  return id ? `…${id.slice(-8).toUpperCase()}` : "";
}

// datetime-local envía "YYYY-MM-DDTHH:mm" sin zona. La operación es en Lima
// (UTC-5), así que fijamos el offset para que el rango no se desplace.
function parseLimaDate(value?: string): Date | undefined {
  if (!value) return undefined;
  const hasZone = /(?:Z|[+-]\d{2}:?\d{2})$/i.test(value);
  const withSeconds = value.length === 16 ? `${value}:00` : value;
  const date = new Date(hasZone ? value : `${withSeconds}-05:00`);
  return Number.isNaN(date.getTime()) ? undefined : date;
}

export default async function AuditoriaPage({
  searchParams,
}: {
  searchParams: Promise<{
    page?: string;
    action?: string;
    actorId?: string;
    from?: string;
    to?: string;
  }>;
}) {
  const sp = await searchParams;
  const currentPage = Math.max(1, Number(sp.page) || 1);
  const LIMIT = 25;
  const skip = (currentPage - 1) * LIMIT;

  const filterAction = sp.action || undefined;
  const filterActorId = sp.actorId || undefined;
  const filterFrom = parseLimaDate(sp.from);
  const filterTo = parseLimaDate(sp.to);

  // Construir where dinámico
  const where: any = {};
  if (filterAction) where.action = filterAction;
  if (filterActorId) where.actorId = filterActorId;
  if (filterFrom || filterTo) {
    where.createdAt = {};
    if (filterFrom) where.createdAt.gte = filterFrom;
    if (filterTo) where.createdAt.lte = filterTo;
  }

  // Cargar registros y lista de actores autorizados
  const [total, logs, users] = await Promise.all([
    prisma.auditLog.count({ where }),
    prisma.auditLog.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip,
      take: LIMIT,
      include: { actor: { select: { id: true, name: true, email: true } } },
    }),
    prisma.user.findMany({
      where: { role: { name: { in: ["COORDINATOR", "SUPERADMIN", "SCANNER", "WAITER"] } } },
      select: { id: true, name: true, email: true },
      orderBy: { name: "asc" },
    }),
  ]);

  const totalPages = Math.ceil(total / LIMIT);

  function buildUrl(overrides: Record<string, string | undefined>) {
    const params = new URLSearchParams();
    const merged = {
      page: "1",
      action: sp.action,
      actorId: sp.actorId,
      from: sp.from,
      to: sp.to,
      ...overrides,
    };
    Object.entries(merged).forEach(([k, v]) => {
      if (v) params.set(k, v);
    });
    return `/admin/auditoria?${params.toString()}`;
  }

  return (
    <div className="p-4 sm:p-6 md:p-10 max-w-[1500px] mx-auto">
      {/* ── HEADER ─────────────────────────────────────────── */}
      <div className="mb-8">
        <Link
          href="/admin"
          className="text-xs font-bold text-slate-500 hover:text-[#1D5BFF] uppercase tracking-wider flex items-center gap-2 mb-5 transition-all duration-200"
        >
          <ArrowLeft className="w-4 h-4" /> Volver al Panel
        </Link>
        <div className="flex items-center gap-3">
          <div className="bg-amber-50 border border-amber-200 p-2.5 rounded-xl">
            <ShieldCheck className="w-7 h-7 text-amber-700" />
          </div>
          <div>
            <h1 className="text-3xl font-display font-black text-[#0B1938] uppercase tracking-tight">
              Log de Auditoría Forense
            </h1>
            <p className="text-slate-500 text-xs mt-0.5 font-medium">
              Trazabilidad inmutable de operaciones (quién, cuándo, dónde y cómo)
            </p>
          </div>
        </div>
      </div>

      {/* ── FILTROS ─────────────────────────────────────────── */}
      <form method="GET" action="/admin/auditoria" className="mb-6">
        <div className="bg-white border border-gray-200 rounded-2xl p-4 sm:p-5 shadow-sm">
          <div className="flex items-center gap-2 mb-4">
            <Filter className="w-4 h-4 text-[#1D5BFF]" />
            <p className="text-xs font-bold text-slate-500 uppercase tracking-widest">
              Filtrar Línea de Tiempo
            </p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {/* Acción */}
            <div>
              <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-widest mb-1.5">
                Acción
              </label>
              <select
                name="action"
                defaultValue={sp.action ?? ""}
                className="w-full bg-white border border-gray-200 px-3 py-2.5 text-slate-800 text-sm focus:border-[#1D5BFF] focus:ring-2 focus:ring-[#1D5BFF]/10 focus:outline-none rounded-lg transition-all duration-200"
              >
                {ACTION_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
            </div>

            {/* Actor */}
            <div>
              <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-widest mb-1.5">
                Usuario / Actor
              </label>
              <select
                name="actorId"
                defaultValue={sp.actorId ?? ""}
                className="w-full bg-white border border-gray-200 px-3 py-2.5 text-slate-800 text-sm focus:border-[#1D5BFF] focus:ring-2 focus:ring-[#1D5BFF]/10 focus:outline-none rounded-lg transition-all duration-200"
              >
                <option value="">Todos los actores</option>
                {users.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.name ?? u.email}
                  </option>
                ))}
              </select>
            </div>

            {/* Desde */}
            <div>
              <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-widest mb-1.5">
                Fecha Desde
              </label>
              <input
                type="datetime-local"
                name="from"
                defaultValue={sp.from ?? ""}
                className="w-full bg-white border border-gray-200 px-3 py-2.5 text-slate-800 text-sm focus:border-[#1D5BFF] focus:ring-2 focus:ring-[#1D5BFF]/10 focus:outline-none rounded-lg transition-all duration-200"
              />
            </div>

            {/* Hasta */}
            <div>
              <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-widest mb-1.5">
                Fecha Hasta
              </label>
              <input
                type="datetime-local"
                name="to"
                defaultValue={sp.to ?? ""}
                className="w-full bg-white border border-gray-200 px-3 py-2.5 text-slate-800 text-sm focus:border-[#1D5BFF] focus:ring-2 focus:ring-[#1D5BFF]/10 focus:outline-none rounded-lg transition-all duration-200"
              />
            </div>
          </div>

          <div className="flex gap-3 mt-4">
            <button
              type="submit"
              className="bg-[#1D5BFF] hover:bg-[#1749D6] text-white font-bold text-xs uppercase tracking-widest px-5 py-2.5 rounded-xl transition-all duration-200 min-h-[40px]"
            >
              Aplicar Filtros
            </button>
            <Link
              href="/admin/auditoria"
              className="bg-white hover:bg-gray-50 text-slate-600 font-bold text-xs uppercase tracking-widest px-5 py-2.5 rounded-xl transition-all duration-200 border border-gray-200 min-h-[40px] flex items-center"
            >
              Limpiar
            </Link>
          </div>
        </div>
      </form>

      {/* ── CONTADOR Y METADATA ──────────────────────────────── */}
      <div className="mb-4 flex items-center justify-between">
        <p className="text-sm text-slate-500">
          <span className="font-bold text-[#0B1938]">{total}</span> eventos forenses registrados
        </p>
        <p className="text-xs text-slate-400">
          Pág. {currentPage} de {totalPages || 1}
        </p>
      </div>

      {/* ── TABLA DE LOGS ───────────────────────────────────── */}
      <div className="bg-white border border-gray-200 rounded-3xl overflow-hidden shadow-sm">
        {/* Móvil */}
        <div className="md:hidden divide-y divide-gray-100">
          {logs.length === 0 ? (
            <p className="text-slate-500 text-sm text-center py-10">
              Sin registros coincidentes con los filtros seleccionados.
            </p>
          ) : (
            logs.map((log) => {
              const { icon: Icon, color, bg } = actionIcon(log.action);
              const after = log.after as any;
              return (
                <div key={log.id} className="p-4 space-y-2">
                  <div className="flex items-start gap-3">
                    <div className={`${bg} p-2 rounded-lg shrink-0 mt-0.5`}>
                      <Icon className={`w-4 h-4 ${color}`} />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className={`text-xs font-black uppercase tracking-wider ${color}`}>
                        {fmtAction(log.action)}
                      </p>
                      <p className="text-[#0B1938] text-sm font-bold mt-0.5">
                        {log.actor?.name ?? "Sistema"}{" "}
                        <span className="text-slate-400 font-normal">en</span>{" "}
                        {log.entity} {short(log.entityId)}
                      </p>
                      <p className="text-slate-400 text-[11px] mt-0.5">{fmtDate(log.createdAt)}</p>
                    </div>
                  </div>
                  {after?.total && (
                    <div className="ml-11 text-xs text-slate-500">
                      Monto:{" "}
                      <span className="text-amber-700 font-bold">
                        S/ {Number(after.total).toFixed(2)}
                      </span>
                    </div>
                  )}
                  <div className="ml-11 flex gap-2 flex-wrap">
                    {log.ipAddress && (
                      <span className="text-[10px] font-mono bg-gray-50 text-slate-500 px-2 py-0.5 rounded border border-gray-200">
                        IP: {log.ipAddress}
                      </span>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Desktop */}
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-gray-50 text-slate-500 text-[10px] uppercase tracking-widest border-b border-gray-200">
                <th className="p-4 font-bold w-12" />
                <th className="p-4 font-bold">Acción</th>
                <th className="p-4 font-bold">Actor</th>
                <th className="p-4 font-bold">Entidad</th>
                <th className="p-4 font-bold">Detalle Forense</th>
                <th className="p-4 font-bold">IP & Agente</th>
                <th className="p-4 font-bold">Fecha / Hora</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {logs.length === 0 ? (
                <tr>
                  <td colSpan={7} className="p-10 text-center text-slate-500 text-sm">
                    Sin registros coincidentes con los filtros seleccionados.
                  </td>
                </tr>
              ) : (
                logs.map((log) => {
                  const { icon: Icon, color, bg } = actionIcon(log.action);
                  const after = log.after as any;
                  const before = log.before as any;
                  return (
                    <tr key={log.id} className="hover:bg-gray-50 transition-all duration-200">
                      <td className="p-4">
                        <div className={`${bg} p-2 rounded-lg w-fit`}>
                          <Icon className={`w-4 h-4 ${color}`} />
                        </div>
                      </td>
                      <td className="p-4">
                        <span className={`text-xs font-black uppercase tracking-wider ${color}`}>
                          {fmtAction(log.action)}
                        </span>
                      </td>
                      <td className="p-4">
                        <p className="text-sm font-bold text-[#0B1938]">
                          {log.actor?.name ?? "Sistema"}
                        </p>
                        <p className="text-[11px] text-slate-400">{log.actor?.email ?? "—"}</p>
                      </td>
                      <td className="p-4">
                        <p className="text-xs font-bold text-slate-700">{log.entity}</p>
                        <p className="font-mono text-[10px] text-slate-400">{short(log.entityId)}</p>
                      </td>
                      <td className="p-4 max-w-[260px]">
                        <div className="space-y-1">
                          {before?.status && (
                            <p className="text-[11px] text-slate-500">
                              Estado previo:{" "}
                              <span className="text-slate-700 font-mono">{before.status}</span>
                            </p>
                          )}
                          {after?.status && (
                            <p className="text-[11px] text-slate-500">
                              Estado final:{" "}
                              <span className="text-emerald-700 font-mono font-bold">
                                {after.status}
                              </span>
                            </p>
                          )}
                          {after?.total && (
                            <p className="text-[11px] text-amber-700 font-bold">
                              Monto: S/ {Number(after.total).toFixed(2)}
                            </p>
                          )}
                          {after?.reason && (
                            <p className="text-[10px] text-rose-600 italic truncate">
                              Motivo: {after.reason}
                            </p>
                          )}
                          {after?.ticketsCancelled !== undefined && (
                            <p className="text-[10px] text-rose-600">
                              {after.ticketsCancelled} ticket(s) cancelados
                            </p>
                          )}
                        </div>
                      </td>
                      <td className="p-4">
                        <p className="font-mono text-[11px] text-slate-600">
                          {log.ipAddress ?? "—"}
                        </p>
                        {log.userAgent && (
                          <p className="text-[10px] text-slate-400 max-w-[150px] truncate" title={log.userAgent}>
                            {log.userAgent}
                          </p>
                        )}
                      </td>
                      <td className="p-4">
                        <p className="text-xs text-slate-600 font-medium whitespace-nowrap">
                          {fmtDate(log.createdAt)}
                        </p>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Paginación */}
        <div className="p-4 sm:p-5 border-t border-gray-200 flex flex-col sm:flex-row items-center justify-between gap-3 bg-gray-50">
          <p className="text-xs sm:text-sm text-slate-500">
            Mostrando <span className="font-bold text-[#0B1938]">{skip + 1}</span> -{" "}
            <span className="font-bold text-[#0B1938]">{Math.min(skip + LIMIT, total)}</span> de{" "}
            <span className="font-bold text-[#0B1938]">{total}</span> eventos
          </p>
          <div className="flex items-center gap-2">
            <Link
              href={buildUrl({ page: String(currentPage - 1) })}
              className={`p-2.5 rounded-xl border border-gray-200 flex items-center justify-center min-w-[40px] min-h-[40px] transition-all duration-200 ${
                currentPage === 1
                  ? "pointer-events-none opacity-30"
                  : "bg-white hover:bg-gray-100 text-slate-600"
              }`}
            >
              <ChevronLeft className="w-5 h-5" />
            </Link>
            <span className="text-xs font-bold text-[#0B1938] bg-white border border-gray-200 px-4 py-2 rounded-lg">
              {currentPage} / {totalPages || 1}
            </span>
            <Link
              href={buildUrl({ page: String(currentPage + 1) })}
              className={`p-2.5 rounded-xl border border-gray-200 flex items-center justify-center min-w-[40px] min-h-[40px] transition-all duration-200 ${
                currentPage >= totalPages
                  ? "pointer-events-none opacity-30"
                  : "bg-white hover:bg-gray-100 text-slate-600"
              }`}
            >
              <ChevronRight className="w-5 h-5" />
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
