// app/coordinador/page.tsx
import { prisma } from "@/lib/prisma";
import { auth } from "@/auth";
import { formatPrice } from "@/lib/utils";
import Link from "next/link";
import {
  ChevronLeft,
  ChevronRight,
  Eye,
  CalendarDays,
  Phone,
  CreditCard,
} from "lucide-react";
import EventFilter from "./EventFilter";
import CoordinadorStats from "./CoordinadorStats";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

export const dynamic = "force-dynamic";

function statusBadge(status: string) {
  switch (status) {
    case "PENDING":
    case "AWAITING_CONFIRMATION":
      return { label: "Pendiente", className: "bg-amber-50 text-amber-700 border-amber-200" };
    case "PENDING_BALANCE":
      return { label: "Saldo en puerta", className: "bg-orange-50 text-orange-700 border-orange-200" };
    case "PAID":
      return { label: "Confirmada", className: "bg-emerald-50 text-emerald-700 border-emerald-200" };
    case "REFUNDED":
      return { label: "Reembolsada", className: "bg-rose-50 text-rose-600 border-rose-200" };
    case "CANCELLED":
      return { label: "Cancelada", className: "bg-slate-100 text-slate-500 border-slate-200" };
    case "FAILED":
      return { label: "Fallida", className: "bg-rose-50 text-rose-600 border-rose-200" };
    case "EXPIRED":
      return { label: "Expirada", className: "bg-slate-100 text-slate-500 border-slate-200" };
    default:
      return { label: status, className: "bg-slate-100 text-slate-500 border-slate-200" };
  }
}

export default async function CoordinadorDashboard({
  searchParams,
}: {
  searchParams: Promise<{ page?: string; eventId?: string }>;
}) {
  const { page, eventId } = await searchParams;
  const currentPage = Math.max(1, Number(page) || 1);
  const ITEMS_PER_PAGE = 30;
  const skip = (currentPage - 1) * ITEMS_PER_PAGE;

  const session = await auth();
  const isSuperadmin = session?.user?.role === "SUPERADMIN";
  const userId = session?.user?.id;

  // Regla: si el coordinador tiene eventos asignados, ve esos. Si el campo
  // coordinatorId está vacío en la BD, el panel cae en los eventos publicados
  // para que pueda validar pagos igualmente.
  // Superadmin evita las dos consultas de asignación/publicados.
  let events: { id: string; title: string }[];

  if (isSuperadmin) {
    events = await prisma.event.findMany({
      orderBy: { startsAt: "desc" },
      select: { id: true, title: true },
    });
  } else {
    const [assignedEvents, publishedEvents] = await Promise.all([
      prisma.event.findMany({
        where: { coordinatorId: userId },
        orderBy: { startsAt: "desc" },
        select: { id: true, title: true },
      }),
      prisma.event.findMany({
        where: { status: "PUBLISHED" },
        orderBy: { startsAt: "desc" },
        select: { id: true, title: true },
      }),
    ]);

    events = assignedEvents.length > 0 ? assignedEvents : publishedEvents;
  }

  const allowedEventIds = events.map((event) => event.id);
  const selectedEventId =
    eventId && allowedEventIds.includes(eventId) ? eventId : undefined;

  const eventScope = isSuperadmin
    ? {}
    : { eventId: { in: allowedEventIds } };

  const where = selectedEventId
    ? { eventId: selectedEventId }
    : eventScope;

  const [totalOrders, pendingCount, paidCount, orders] = await Promise.all([
    prisma.order.count({ where }),
    prisma.order.count({
      where: {
        ...where,
        status: { in: ["PENDING", "AWAITING_CONFIRMATION", "PENDING_BALANCE"] },
      },
    }),
    prisma.order.count({ where: { ...where, status: "PAID" } }),
    prisma.order.findMany({
      where,
      orderBy: { createdAt: "desc" },
      // Solo los campos que pinta la tabla: evita traer el evento completo.
      select: {
        id: true,
        code: true,
        buyerName: true,
        buyerEmail: true,
        buyerPhone: true,
        buyerDocument: true,
        status: true,
        total: true,
        event: { select: { title: true } },
      },
      skip,
      take: ITEMS_PER_PAGE,
    }),
  ]);

  const totalPages = Math.ceil(totalOrders / ITEMS_PER_PAGE);

  const pageUrl = (targetPage: number) =>
    `/coordinador?page=${targetPage}${selectedEventId ? `&eventId=${selectedEventId}` : ""}`;

  return (
    <div className="p-4 sm:p-6 md:p-10 max-w-[1600px] mx-auto">
      <div className="mb-6 sm:mb-8">
        <h1 className="text-3xl sm:text-4xl font-display font-black text-[#0B1938] uppercase tracking-tight">
          Gestión de Órdenes
        </h1>
        <p className="text-slate-500 text-xs sm:text-sm mt-1 font-medium">
          Verifica comprobantes de pago de WhatsApp y confirma reservas.
        </p>
      </div>

      {/* FILTRO POR EVENTO */}
      <div className="bg-white border border-gray-200 rounded-2xl p-4 sm:p-5 mb-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-sm">
        <div className="flex items-center gap-2">
          <CalendarDays className="w-4 h-4 text-[#1D5BFF]" />
          <span className="text-xs font-bold text-slate-500 uppercase tracking-widest">
            Filtrar por evento
          </span>
        </div>
        <EventFilter events={events} value={selectedEventId ?? ""} />
      </div>

      {/* KPIS RESPONSIVOS */}
      <CoordinadorStats
        pendingCount={pendingCount}
        paidCount={paidCount}
        totalOrders={totalOrders}
      />

      {/* CONTENEDOR DE ÓRDENES */}
      <div className="bg-white border border-gray-200 rounded-3xl overflow-hidden shadow-sm">
        {/* VISTA MÓVIL (<md / 375px): CARDS TOUCH-FRIENDLY */}
        <div className="md:hidden divide-y divide-gray-100">
          {orders.map((order) => {
            const badge = statusBadge(order.status);
            return (
              <div key={order.id} className="p-4 flex flex-col gap-3">
                <div className="flex justify-between items-start gap-2">
                  <div>
                    <Link
                      href={`/coordinador/ordenes/${order.code}`}
                      className="inline-block font-mono text-xs font-bold text-[#1D5BFF] bg-blue-50 px-2 py-0.5 rounded border border-blue-100 hover:underline"
                    >
                      {order.code}
                    </Link>
                    <p className="font-bold text-[#0B1938] text-sm mt-1">{order.buyerName}</p>
                    <p className="text-[11px] text-slate-400">{order.buyerEmail}</p>
                    <div className="flex flex-wrap gap-x-3 gap-y-0.5 text-[11px] text-slate-500 mt-1">
                      <span className="inline-flex items-center gap-1">
                        <Phone className="w-3 h-3 text-slate-400" />
                        {order.buyerPhone || "Sin teléfono"}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <CreditCard className="w-3 h-3 text-slate-400" />
                        DNI: {order.buyerDocument || "—"}
                      </span>
                    </div>
                  </div>
                  <span className={`px-2.5 py-1 text-[10px] font-bold rounded-full uppercase tracking-wider shrink-0 border ${badge.className}`}>
                    {badge.label}
                  </span>
                </div>

                <div className="flex justify-between items-center text-xs text-slate-600 pt-1">
                  <span className="truncate max-w-[200px] text-slate-400">{order.event.title}</span>
                  <span className="font-display font-black text-[#0B1938] text-base">
                    {formatPrice(Number(order.total))}
                  </span>
                </div>

                <Link
                  href={`/coordinador/ordenes/${order.code}`}
                  className="w-full bg-white hover:bg-gray-50 border border-gray-200 text-[#1D5BFF] py-2.5 px-4 rounded-xl text-xs font-bold uppercase tracking-widest flex items-center justify-center gap-2 transition-all duration-200 min-h-[42px]"
                >
                  <Eye className="w-4 h-4" /> Revisar
                </Link>
              </div>
            );
          })}
          {orders.length === 0 && (
            <p className="p-10 text-center text-slate-500 text-sm">
              No hay órdenes para los eventos disponibles.
            </p>
          )}
        </div>

        {/* VISTA DESKTOP (>=md): TABLA SHADCN */}
        <div className="hidden md:block">
          <Table>
            <TableHeader>
              <TableRow className="border-[#EEF2F7] hover:bg-transparent">
                <TableHead className="h-10 px-4 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  Código
                </TableHead>
                <TableHead className="h-10 px-4 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  Cliente / Contacto
                </TableHead>
                <TableHead className="h-10 px-4 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  Evento
                </TableHead>
                <TableHead className="h-10 px-4 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  Total
                </TableHead>
                <TableHead className="h-10 px-4 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  Estado
                </TableHead>
                <TableHead className="h-10 px-4 text-right text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  Acciones
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {orders.map((order) => {
                const badge = statusBadge(order.status);
                return (
                  <TableRow key={order.id} className="border-[#F4F6FA] hover:bg-[#F8FAFC]">
                    <TableCell className="px-4 py-3">
                      <Link
                        href={`/coordinador/ordenes/${order.code}`}
                        className="font-mono text-[11px] font-semibold text-[#1D5BFF] hover:underline"
                      >
                        {order.code}
                      </Link>
                    </TableCell>
                    <TableCell className="px-4 py-3 whitespace-normal">
                      <p className="font-semibold text-[#0B1938] text-[12px]">{order.buyerName}</p>
                      <p className="text-[10px] text-slate-400 mt-0.5">{order.buyerEmail}</p>
                      <p className="text-[10px] text-slate-500 mt-1 inline-flex items-center gap-1">
                        <Phone className="w-3 h-3 text-slate-400" />
                        {order.buyerPhone || "Sin teléfono"}
                      </p>
                      <p className="text-[10px] text-slate-500 mt-0.5 inline-flex items-center gap-1 ml-3">
                        <CreditCard className="w-3 h-3 text-slate-400" />
                        DNI: {order.buyerDocument || "—"}
                      </p>
                    </TableCell>
                    <TableCell className="px-4 py-3 whitespace-normal text-[12px] text-slate-600">
                      {order.event.title}
                    </TableCell>
                    <TableCell className="px-4 py-3 text-[12px] font-semibold text-[#0B1938] tabular-nums">
                      {formatPrice(Number(order.total))}
                    </TableCell>
                    <TableCell className="px-4 py-3">
                      <span className={`inline-flex rounded-full border px-2 py-0.5 text-[10px] font-semibold ${badge.className}`}>
                        {badge.label}
                      </span>
                    </TableCell>
                    <TableCell className="px-4 py-3 text-right">
                      <Link
                        href={`/coordinador/ordenes/${order.code}`}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-gray-200 bg-white px-2.5 py-1.5 text-[10px] font-semibold uppercase tracking-wide text-slate-600 transition-colors hover:border-[#1D5BFF]/40 hover:text-[#1D5BFF]"
                      >
                        <Eye className="h-3 w-3" /> Revisar
                      </Link>
                    </TableCell>
                  </TableRow>
                );
              })}
              {orders.length === 0 && (
                <TableRow>
                  <TableCell colSpan={6} className="px-4 py-10 text-center text-sm text-slate-500 whitespace-normal">
                    No hay órdenes para los eventos disponibles.
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </div>

        {/* PAGINACIÓN */}
        <div className="p-4 sm:p-5 border-t border-gray-200 flex flex-col sm:flex-row items-center justify-between gap-3 bg-gray-50">
          <p className="text-xs sm:text-sm text-slate-500 text-center sm:text-left">
            Mostrando <span className="font-bold text-[#0B1938]">{orders.length === 0 ? 0 : skip + 1}</span> -{" "}
            <span className="font-bold text-[#0B1938]">{Math.min(skip + ITEMS_PER_PAGE, totalOrders)}</span> de{" "}
            <span className="font-bold text-[#0B1938]">{totalOrders}</span> órdenes
          </p>

          <div className="flex items-center gap-2">
            <Link
              href={pageUrl(currentPage - 1)}
              className={`p-2.5 rounded-lg border border-gray-200 transition-all duration-200 flex items-center justify-center min-w-[40px] min-h-[40px] ${
                currentPage === 1
                  ? "pointer-events-none opacity-30"
                  : "bg-white hover:bg-gray-100 text-slate-600"
              }`}
            >
              <ChevronLeft className="w-5 h-5" />
            </Link>

            <span className="text-xs sm:text-sm font-bold text-[#0B1938] bg-white border border-gray-200 px-4 py-2 rounded-lg">
              Pág. {currentPage} / {totalPages || 1}
            </span>

            <Link
              href={pageUrl(currentPage + 1)}
              className={`p-2.5 rounded-lg border border-gray-200 transition-all duration-200 flex items-center justify-center min-w-[40px] min-h-[40px] ${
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
