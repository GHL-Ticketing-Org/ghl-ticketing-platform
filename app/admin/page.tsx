// app/admin/page.tsx
import Link from "next/link";
import {
  Activity,
  Ban,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Eye,
  Plus,
  ScanLine,
  ShieldCheck,
  Utensils,
} from "lucide-react";
import { prisma } from "@/lib/prisma";
import { cn, formatPrice } from "@/lib/utils";
import DashboardStats from "@/components/admin/DashboardStats";
import HoverLift from "@/components/admin/HoverLift";
import SheetSyncStatusCard from "@/components/admin/SheetSyncStatusCard";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

export const dynamic = "force-dynamic";

const ITEMS_PER_PAGE = 8;

function fmtAction(action: string, actor: string): string {
  switch (action) {
    case "CONFIRM_PAYMENT":
      return `${actor} confirmó un pago`;
    case "SCAN_TICKET":
      return `${actor} escaneó un ticket`;
    case "DELIVER_PRODUCT":
      return `${actor} registró una entrega`;
    case "REFUND_ORDER":
      return `${actor} reembolsó una orden`;
    case "CANCEL_ORDER":
      return `${actor} canceló una orden`;
    default:
      return `${actor} realizó ${action}`;
  }
}

function actionMeta(action: string) {
  switch (action) {
    case "CONFIRM_PAYMENT":
      return { icon: CheckCircle2, color: "text-emerald-600", bg: "bg-emerald-50" };
    case "SCAN_TICKET":
      return { icon: ScanLine, color: "text-[#1D5BFF]", bg: "bg-blue-50" };
    case "DELIVER_PRODUCT":
      return { icon: Utensils, color: "text-amber-600", bg: "bg-amber-50" };
    case "REFUND_ORDER":
    case "CANCEL_ORDER":
      return { icon: Ban, color: "text-rose-600", bg: "bg-rose-50" };
    default:
      return { icon: Activity, color: "text-slate-500", bg: "bg-slate-100" };
  }
}

function fmtRelTime(date: Date): string {
  const diff = Math.floor((Date.now() - date.getTime()) / 1000);
  if (diff < 60) return "hace un momento";
  if (diff < 3600) return `hace ${Math.floor(diff / 60)} min`;
  if (diff < 86400) return `hace ${Math.floor(diff / 3600)} h`;
  return new Intl.DateTimeFormat("es-PE", {
    day: "2-digit",
    month: "short",
    timeZone: "America/Lima",
  }).format(date);
}

function statusClasses(status: string): string {
  switch (status) {
    case "PAID":
      return "border-emerald-200 bg-emerald-50 text-emerald-700";
    case "PENDING":
      return "border-amber-200 bg-amber-50 text-amber-700";
    case "AWAITING_CONFIRMATION":
      return "border-orange-200 bg-orange-50 text-orange-700";
    case "PENDING_BALANCE":
      return "border-orange-200 bg-orange-50 text-orange-700";
    case "REFUNDED":
      return "border-rose-200 bg-rose-50 text-rose-600";
    case "CANCELLED":
      return "border-slate-200 bg-slate-100 text-slate-500";
    default:
      return "border-slate-200 bg-slate-50 text-slate-500";
  }
}

function statusLabel(status: string): string {
  const labels: Record<string, string> = {
    PAID: "Pagada",
    PENDING: "Pendiente",
    AWAITING_CONFIRMATION: "En revisión",
    PENDING_BALANCE: "Saldo en puerta",
    REFUNDED: "Reembolsada",
    CANCELLED: "Cancelada",
    EXPIRED: "Expirada",
  };
  return labels[status] ?? status;
}

export default async function AdminDashboard({
  searchParams,
}: {
  searchParams: Promise<{ page?: string }>;
}) {
  const { page } = await searchParams;
  const currentPage = Math.max(1, Number(page) || 1);
  const skip = (currentPage - 1) * ITEMS_PER_PAGE;

  const now = new Date();
  const limaParts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Lima",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);
  const part = (type: string) => limaParts.find((p) => p.type === type)?.value ?? "01";
  const todayStart = new Date(
    `${part("year")}-${part("month")}-${part("day")}T00:00:00-05:00`
  );
  const tomorrowStart = new Date(todayStart.getTime() + 24 * 60 * 60 * 1000);
  const yesterdayStart = new Date(todayStart.getTime() - 24 * 60 * 60 * 1000);
  const weekStart = new Date(todayStart.getTime() - 6 * 24 * 60 * 60 * 1000);

  const [
    salesTodayAgg,
    salesYesterdayAgg,
    totalRevenueAgg,
    pendingCount,
    scannedToday,
    totalTickets,
    usedTickets,
    totalOrders,
    orders,
    auditLogs,
    sheetPending,
    sheetSynced,
    sheetFailed,
    activeEvent,
    weekOrders,
  ] = await Promise.all([
    prisma.order.aggregate({
      where: { status: "PAID", paidAt: { gte: todayStart, lt: tomorrowStart } },
      _sum: { total: true },
    }),
    prisma.order.aggregate({
      where: { status: "PAID", paidAt: { gte: yesterdayStart, lt: todayStart } },
      _sum: { total: true },
    }),
    prisma.order.aggregate({ where: { status: "PAID" }, _sum: { total: true } }),
    prisma.order.count({
      where: { status: { in: ["PENDING", "AWAITING_CONFIRMATION", "PENDING_BALANCE"] } },
    }),
    prisma.ticket.count({
      where: { status: "USED", scannedAt: { gte: todayStart, lt: tomorrowStart } },
    }),
    prisma.ticket.count(),
    prisma.ticket.count({ where: { status: "USED" } }),
    prisma.order.count(),
    prisma.order.findMany({
      orderBy: { createdAt: "desc" },
      skip,
      take: ITEMS_PER_PAGE,
      // Proyección mínima: la tabla solo usa estos campos.
      select: {
        id: true,
        code: true,
        buyerName: true,
        buyerEmail: true,
        status: true,
        total: true,
        event: { select: { title: true } },
      },
    }),
    prisma.auditLog.findMany({
      orderBy: { createdAt: "desc" },
      take: 5,
      include: { actor: { select: { name: true } } },
    }),
    prisma.sheetSyncQueue.count({ where: { status: "PENDING" } }),
    prisma.sheetSyncQueue.count({ where: { status: "SYNCED" } }),
    prisma.sheetSyncQueue.count({ where: { status: "FAILED" } }),
    prisma.event.findFirst({
      where: { status: { in: ["PUBLISHED", "SOLD_OUT"] } },
      orderBy: { startsAt: "asc" },
      select: { title: true },
    }),
    prisma.order.findMany({
      where: { status: "PAID", paidAt: { gte: weekStart, lt: tomorrowStart } },
      select: { paidAt: true, total: true },
    }),
  ]);

  const salesToday = Number(salesTodayAgg._sum.total ?? 0);
  const salesYesterday = Number(salesYesterdayAgg._sum.total ?? 0);
  const totalRevenue = Number(totalRevenueAgg._sum.total ?? 0);

  const salesDelta =
    salesYesterday > 0 ? ((salesToday - salesYesterday) / salesYesterday) * 100 : null;
  const salesTrend =
    salesDelta === null
      ? "Sin base de ayer"
      : `${salesDelta >= 0 ? "+" : ""}${salesDelta.toFixed(1)}%`;
  const salesTrendTone =
    salesDelta === null ? "neutral" : salesDelta >= 0 ? "positive" : "negative";

  const attendancePct =
    totalTickets > 0 ? Math.round((usedTickets / totalTickets) * 100) : 0;

  const dayKey = (date: Date) =>
    new Intl.DateTimeFormat("en-CA", {
      timeZone: "America/Lima",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(date);

  const salesByDay = new Map<string, number>();
  for (let i = 6; i >= 0; i--) {
    salesByDay.set(dayKey(new Date(todayStart.getTime() - i * 24 * 60 * 60 * 1000)), 0);
  }
  for (const order of weekOrders) {
    if (!order.paidAt) continue;
    const key = dayKey(order.paidAt);
    if (salesByDay.has(key)) {
      salesByDay.set(key, (salesByDay.get(key) ?? 0) + Number(order.total));
    }
  }

  const dateLabel = new Intl.DateTimeFormat("es-PE", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "America/Lima",
  }).format(now);

  const totalPages = Math.ceil(totalOrders / ITEMS_PER_PAGE);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-[0.22em] text-[#1D5BFF]">
            GHL · Curae Control
          </p>
          <h1 className="mt-2 text-[30px] font-extrabold leading-tight tracking-tight text-[#0B1938]">
            Panel de Control
          </h1>
          <p className="mt-1 text-[13px] text-slate-500">
            Resumen operativo de {dateLabel}
            {activeEvent ? ` · ${activeEvent.title}` : ""}
          </p>
        </div>

        <Link
          href="/admin/eventos/crear"
          className="inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-[#1D5BFF] px-4 text-[13px] font-semibold text-white shadow-[0_8px_20px_-10px_rgba(29,91,255,0.8)] transition-all duration-200 hover:bg-[#1749D6] hover:shadow-md"
        >
          <Plus className="h-4 w-4" />
          Crear Evento
        </Link>
      </div>

      {/* KPIs con coreografía Curae */}
      <DashboardStats
        salesToday={salesToday}
        salesTrend={salesTrend}
        salesTrendTone={salesTrendTone}
        pendingOrders={pendingCount}
        scannedToday={scannedToday}
        attendanceLabel={`${attendancePct}% del total`}
        totalRevenue={totalRevenue}
        sparkline={Array.from(salesByDay.values())}
      />

      {/* Tabla + actividad */}
      <div className="grid gap-6 xl:grid-cols-[1.6fr_1fr]">
        <HoverLift className="overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white shadow-[0_1px_2px_rgba(11,25,56,0.04)]">
          <div className="flex items-center justify-between border-b border-[#EEF2F7] px-5 py-4">
            <div>
              <h2 className="text-[14px] font-bold text-[#0B1938]">Órdenes recientes</h2>
              <p className="text-[11px] text-slate-400">
                Últimos movimientos de la operación
              </p>
            </div>
            <Link
              href="/admin/tickets"
              className="text-[11px] font-semibold uppercase tracking-wider text-[#1D5BFF] hover:text-[#1749D6]"
            >
              Ver historial
            </Link>
          </div>

          {orders.length === 0 ? (
            <div className="px-6 py-14 text-center">
              <p className="text-sm font-medium text-slate-500">
                Todavía no hay órdenes registradas.
              </p>
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow className="border-[#EEF2F7] hover:bg-transparent">
                  <TableHead className="h-10 px-4 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    Código
                  </TableHead>
                  <TableHead className="h-10 px-4 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    Cliente
                  </TableHead>
                  <TableHead className="h-10 px-4 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    Total
                  </TableHead>
                  <TableHead className="h-10 px-4 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    Estado
                  </TableHead>
                  <TableHead className="h-10 px-4 text-right text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    Acción
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {orders.map((order) => (
                  <TableRow
                    key={order.id}
                    className="border-[#F4F6FA] hover:bg-[#F8FAFC]"
                  >
                    <TableCell className="px-4 py-3 font-mono text-[11px] font-semibold text-[#1D5BFF]">
                      {order.code}
                    </TableCell>
                    <TableCell className="px-4 py-3">
                      <p className="text-[12px] font-semibold text-[#0B1938]">
                        {order.buyerName}
                      </p>
                      <p className="text-[10px] text-slate-400">{order.buyerEmail}</p>
                    </TableCell>
                    <TableCell className="px-4 py-3 text-[12px] font-semibold text-[#0B1938] tabular-nums">
                      {formatPrice(Number(order.total))}
                    </TableCell>
                    <TableCell className="px-4 py-3">
                      <span
                        className={cn(
                          "inline-flex rounded-full border px-2 py-0.5 text-[10px] font-semibold",
                          statusClasses(order.status)
                        )}
                      >
                        {statusLabel(order.status)}
                      </span>
                    </TableCell>
                    <TableCell className="px-4 py-3 text-right">
                      <Link
                        href={`/admin/ordenes/${order.code}`}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-[#E2E8F0] px-2.5 py-1.5 text-[10px] font-semibold uppercase tracking-wide text-slate-600 transition-all duration-200 hover:border-[#1D5BFF]/30 hover:text-[#1D5BFF] hover:shadow-sm"
                      >
                        <Eye className="h-3 w-3" />
                        Revisar
                      </Link>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}

          <div className="flex items-center justify-between border-t border-[#EEF2F7] px-5 py-3">
            <p className="text-[11px] text-slate-400">
              {totalOrders === 0
                ? "0 órdenes"
                : `Mostrando ${skip + 1}–${Math.min(skip + ITEMS_PER_PAGE, totalOrders)} de ${totalOrders}`}
            </p>
            <div className="flex items-center gap-1.5">
              <Link
                href={`/admin?page=${currentPage - 1}`}
                className={cn(
                  "grid h-8 w-8 place-items-center rounded-lg border border-[#E2E8F0] text-slate-500 transition-all duration-200 hover:text-[#1D5BFF]",
                  currentPage === 1 && "pointer-events-none opacity-30"
                )}
                aria-label="Página anterior"
              >
                <ChevronLeft className="h-4 w-4" />
              </Link>
              <span className="rounded-lg bg-[#F4F6FA] px-3 py-1.5 text-[11px] font-semibold text-[#0B1938]">
                {currentPage} / {totalPages || 1}
              </span>
              <Link
                href={`/admin?page=${currentPage + 1}`}
                className={cn(
                  "grid h-8 w-8 place-items-center rounded-lg border border-[#E2E8F0] text-slate-500 transition-all duration-200 hover:text-[#1D5BFF]",
                  currentPage >= totalPages && "pointer-events-none opacity-30"
                )}
                aria-label="Página siguiente"
              >
                <ChevronRight className="h-4 w-4" />
              </Link>
            </div>
          </div>
        </HoverLift>

        <section className="rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-[0_1px_2px_rgba(11,25,56,0.04)]">
          <div className="mb-4 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="grid h-8 w-8 place-items-center rounded-lg bg-[#1D5BFF]/10 text-[#1D5BFF]">
                <ShieldCheck className="h-4 w-4" />
              </span>
              <div>
                <h2 className="text-[14px] font-bold text-[#0B1938]">Actividad reciente</h2>
                <p className="text-[11px] text-slate-400">Auditoría forense</p>
              </div>
            </div>
            <Link
              href="/admin/auditoria"
              className="text-[11px] font-semibold text-[#1D5BFF] hover:text-[#1749D6]"
            >
              Ver todo
            </Link>
          </div>

          {auditLogs.length === 0 ? (
            <p className="py-8 text-center text-[12px] text-slate-400">
              Sin acciones registradas todavía.
            </p>
          ) : (
            <ul className="space-y-3.5">
              {auditLogs.map((log) => {
                const meta = actionMeta(log.action);
                const Icon = meta.icon;

                return (
                  <li key={log.id} className="flex items-start gap-3">
                    <span
                      className={cn(
                        "mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-lg",
                        meta.bg,
                        meta.color
                      )}
                    >
                      <Icon className="h-4 w-4" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[12px] font-medium text-[#0B1938]">
                        {fmtAction(log.action, log.actor?.name ?? "Sistema")}
                      </p>
                      <p className="text-[10px] text-slate-400">
                        {fmtRelTime(log.createdAt)} · {log.entity} · {log.entityId.slice(-6).toUpperCase()}
                      </p>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>

      <SheetSyncStatusCard
        pending={sheetPending}
        synced={sheetSynced}
        failed={sheetFailed}
      />
    </div>
  );
}
