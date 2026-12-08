// app/admin/logistica/page.tsx
"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Filter,
  Package,
  CheckCircle2,
  Clock,
  User,
  ScanLine,
  ChevronDown,
  Users,
  Ticket,
  Wallet,
  ShoppingBag,
  CalendarDays,
  Phone,
  Mail,
  CreditCard,
} from "lucide-react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

const STATUS_LABELS: Record<string, string> = {
  PENDING: "Pendiente",
  AWAITING_CONFIRMATION: "Por confirmar",
  PENDING_BALANCE: "Saldo en puerta",
  PAID: "Pagada",
  FAILED: "Fallida",
  REFUNDED: "Reembolsada",
  CANCELLED: "Cancelada",
  EXPIRED: "Expirada",
};

const STATUS_CLASSES: Record<string, string> = {
  PAID: "bg-emerald-50 text-emerald-700 border-emerald-200",
  PENDING_BALANCE: "bg-orange-50 text-orange-700 border-orange-200",
  PENDING: "bg-amber-50 text-amber-700 border-amber-200",
  AWAITING_CONFIRMATION: "bg-blue-50 text-blue-700 border-blue-200",
  FAILED: "bg-rose-50 text-rose-600 border-rose-200",
  REFUNDED: "bg-rose-50 text-rose-600 border-rose-200",
  CANCELLED: "bg-slate-100 text-slate-500 border-slate-200",
  EXPIRED: "bg-slate-100 text-slate-500 border-slate-200",
};

function money(value: unknown): string {
  return `S/ ${Number(value ?? 0).toFixed(2)}`;
}

/**
 * Devuelve el correlativo REAL de la orden a partir de su código
 * (ej. GALA-2026-00030 → 30). Si el código no tiene un tramo
 * numérico final, usa la posición de la lista como respaldo.
 */
function orderCorrelative(order: any, index: number, total: number): string {
  const match = String(order?.code ?? "").match(/(\d+)\s*$/);

  if (match) {
    const value = Number(match[1]);
    if (Number.isFinite(value) && value > 0) return String(value);
  }

  return String(Math.max(1, total - index));
}

export default function AdminLogisticsPage() {
  const [events, setEvents] = useState<any[]>([]);
  const [selectedEventId, setSelectedEventId] = useState<string>("");
  const [orders, setOrders] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [expandedOrderId, setExpandedOrderId] = useState<string | null>(null);

  const selectedEvent = useMemo(
    () => events.find((event) => event.id === selectedEventId),
    [events, selectedEventId]
  );

  // Cargar la lista de eventos al inicio
  useEffect(() => {
    fetch("/api/admin/events/list")
      .then((res) => res.json())
      .then((data) => setEvents(Array.isArray(data) ? data : []))
      .catch((err) => console.error(err));
  }, []);

  // Cargar órdenes cuando se selecciona un evento
  useEffect(() => {
    if (!selectedEventId) {
      setOrders([]);
      setExpandedOrderId(null);
      return;
    }
    setLoading(true);
    fetch(`/api/admin/logistics?eventId=${selectedEventId}`)
      .then((res) => res.json())
      .then((data) => {
        setOrders(Array.isArray(data) ? data : []);
        setLoading(false);
      })
      .catch((err) => {
        console.error(err);
        setLoading(false);
      });
  }, [selectedEventId]);

  // Garantía en cliente: el más reciente siempre primero.
  // La consulta Prisma ya ordena por createdAt desc; este sort protege
  // ante respuestas cacheadas o desordenadas por proxies.
  const sortedOrders = useMemo(
    () =>
      [...orders].sort(
        (a, b) =>
          new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      ),
    [orders]
  );

  const summary = useMemo(() => {
    const paidOrders = sortedOrders.filter((order) => order.status === "PAID");
    const ticketsSold = sortedOrders.reduce((acc, order) => {
      const ticketCount = Array.isArray(order.tickets) ? order.tickets.length : 0;
      if (ticketCount > 0) return acc + ticketCount;
      return (
        acc +
        (order.items ?? [])
          .filter((item: any) => item.type === "TICKET")
          .reduce((sum: number, item: any) => sum + (item.quantity ?? 0), 0)
      );
    }, 0);

    const attendees = new Set<string>();
    sortedOrders.forEach((order) => {
      (order.tickets ?? []).forEach((ticket: any) => {
        if (ticket.ownerName) attendees.add(String(ticket.ownerName).toLowerCase());
      });
    });

    const revenue = sortedOrders
      .filter((order) => ["PAID", "PENDING_BALANCE"].includes(order.status))
      .reduce((acc, order) => acc + Number(order.amountPaid ?? 0), 0);

    return {
      totalOrders: sortedOrders.length,
      paidOrders: paidOrders.length,
      ticketsSold,
      attendees: attendees.size || ticketsSold,
      revenue,
    };
  }, [sortedOrders]);

  return (
    <div className="mx-auto max-w-[1600px] p-6 md:p-10">
      <div className="mb-10 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <h1 className="text-3xl font-display font-black uppercase tracking-tight text-[#0B1938] sm:text-4xl">
            Panel de Logística
          </h1>
          <p className="mt-2 font-medium text-slate-500">
            Resumen del evento, compradores y detalle exacto de cada compra.
          </p>
        </div>
        <Link
          href="/admin"
          className="flex items-center gap-2 text-sm font-bold uppercase tracking-wider text-slate-500 transition-all duration-200 hover:text-[#1D5BFF]"
        >
          <ArrowLeft className="w-4 h-4" /> Volver al Panel
        </Link>
      </div>

      {/* Selector de Evento */}
      <div className="mb-8 flex flex-wrap items-center gap-4 rounded-2xl border border-gray-200 bg-white p-6 shadow-sm">
        <Filter className="h-5 w-5 text-[#1D5BFF]" />
        <label className="text-sm font-bold uppercase tracking-widest text-slate-600">
          Seleccionar Evento:
        </label>
        <Select
          value={selectedEventId || null}
          onValueChange={(value) => setSelectedEventId(value ?? "")}
        >
          <SelectTrigger
            aria-label="Seleccionar evento"
            className="h-11 w-full min-w-[300px] rounded-xl border border-gray-200 bg-white px-3.5 text-sm font-medium text-slate-900 opacity-100 shadow-sm transition-all duration-200 hover:border-[#1D5BFF]/40 focus-visible:border-[#1D5BFF] focus-visible:ring-2 focus-visible:ring-[#1D5BFF]/10 sm:w-[420px]"
          >
            <SelectValue placeholder="-- Seleccionar evento --" />
          </SelectTrigger>
          <SelectContent className="rounded-xl border border-gray-200 bg-white p-1 text-slate-900 shadow-xl">
            {events.length === 0 ? (
              <SelectItem value="__empty__" disabled>
                No hay eventos disponibles
              </SelectItem>
            ) : (
              events.map((ev) => (
                <SelectItem
                  key={ev.id}
                  value={ev.id}
                  className="rounded-lg py-2"
                >
                  {ev.title} ({new Date(ev.startsAt).toLocaleDateString("es-PE", { timeZone: "America/Lima" })})
                </SelectItem>
              ))
            )}
          </SelectContent>
        </Select>
      </div>

      {loading && (
        <p className="animate-pulse text-center text-lg font-bold text-[#1D5BFF]">
          Cargando órdenes...
        </p>
      )}

      {!loading && !selectedEventId && (
        <div className="rounded-2xl border border-dashed border-gray-300 bg-white px-6 py-16 text-center">
          <Filter className="mx-auto mb-3 h-8 w-8 text-slate-300" />
          <p className="font-medium text-slate-500">
            Selecciona un evento para ver su resumen de logística.
          </p>
        </div>
      )}

      {!loading && selectedEventId && orders.length === 0 && (
        <div className="rounded-2xl border border-gray-200 bg-white px-6 py-16 text-center">
          <ShoppingBag className="mx-auto mb-3 h-8 w-8 text-slate-300" />
          <p className="font-medium text-slate-500">
            No hay órdenes registradas para este evento.
          </p>
        </div>
      )}

      {!loading && selectedEventId && orders.length > 0 && (
        <>
          {/* RESUMEN DEL EVENTO */}
          <div className="mb-8">
            <div className="mb-4 flex flex-wrap items-center gap-2">
              <h2 className="text-lg font-display font-black uppercase tracking-wide text-[#0B1938]">
                {selectedEvent?.title ?? "Evento seleccionado"}
              </h2>
              {selectedEvent && (
                <span className="inline-flex items-center gap-1 rounded-full border border-gray-200 bg-white px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                  <CalendarDays className="h-3 w-3" />
                  {new Date(selectedEvent.startsAt).toLocaleDateString("es-PE", { timeZone: "America/Lima",
                    day: "2-digit",
                    month: "short",
                    year: "numeric",
                  })}
                </span>
              )}
            </div>

            <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
              <div className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm">
                <div className="mb-3 inline-flex rounded-xl bg-[#1D5BFF]/10 p-2 text-[#1D5BFF]">
                  <ShoppingBag className="h-5 w-5" />
                </div>
                <p className="text-[10px] font-bold uppercase tracking-widest text-slate-400">
                  Órdenes totales
                </p>
                <p className="mt-1 text-3xl font-display font-black text-[#0B1938]">
                  {summary.totalOrders}
                </p>
              </div>
              <div className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm">
                <div className="mb-3 inline-flex rounded-xl bg-emerald-50 p-2 text-emerald-600">
                  <Ticket className="h-5 w-5" />
                </div>
                <p className="text-[10px] font-bold uppercase tracking-widest text-slate-400">
                  Tickets vendidos
                </p>
                <p className="mt-1 text-3xl font-display font-black text-[#0B1938]">
                  {summary.ticketsSold}
                </p>
              </div>
              <div className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm">
                <div className="mb-3 inline-flex rounded-xl bg-violet-50 p-2 text-violet-600">
                  <Users className="h-5 w-5" />
                </div>
                <p className="text-[10px] font-bold uppercase tracking-widest text-slate-400">
                  Asistentes
                </p>
                <p className="mt-1 text-3xl font-display font-black text-[#0B1938]">
                  {summary.attendees}
                </p>
              </div>
              <div className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm">
                <div className="mb-3 inline-flex rounded-xl bg-amber-50 p-2 text-amber-600">
                  <Wallet className="h-5 w-5" />
                </div>
                <p className="text-[10px] font-bold uppercase tracking-widest text-slate-400">
                  Total recaudado
                </p>
                <p className="mt-1 text-2xl font-display font-black text-[#0B1938]">
                  {money(summary.revenue)}
                </p>
                <p className="mt-1 text-[10px] font-medium text-slate-400">
                  {summary.paidOrders} orden(es) pagadas
                </p>
              </div>
            </div>
          </div>

          {/* LISTA NUMERADA DE COMPRADORES */}
          <div className="overflow-hidden rounded-3xl border border-gray-200 bg-white shadow-sm">
            <div className="flex flex-col gap-1 border-b border-gray-200 bg-gray-50 p-5 sm:flex-row sm:items-center sm:justify-between">
              <h3 className="text-sm font-bold text-[#0B1938]">
                Compradores ({sortedOrders.length})
              </h3>
              <p className="text-xs text-slate-400">
                Más recientes primero · Haz clic en un comprador para ver el detalle de su compra y acompañantes.
              </p>
            </div>

            <div className="divide-y divide-gray-100">
              {sortedOrders.map((order, index) => {
                const isOpen = expandedOrderId === order.id;
                const tickets = Array.isArray(order.tickets) ? order.tickets : [];
                const deliveredLogs = (order.items ?? []).flatMap(
                  (item: any) => item.deliveryLogs ?? []
                );
                const firstScan = tickets.find((ticket: any) => ticket.scannedAt);

                return (
                  <div key={order.id}>
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedOrderId((current) =>
                          current === order.id ? null : order.id
                        )
                      }
                      className={`flex w-full flex-wrap items-center gap-4 p-4 text-left transition-all duration-200 sm:p-5 ${
                        isOpen ? "bg-[#F4F6FA]" : "hover:bg-gray-50"
                      }`}
                      aria-expanded={isOpen}
                    >
                      <span
                        className="flex h-11 min-w-11 shrink-0 items-center justify-center rounded-2xl bg-[#0B1938] px-2 font-display text-lg font-black text-white shadow-sm"
                        title={`Orden correlativa #${orderCorrelative(order, index, sortedOrders.length)}`}
                      >
                        {orderCorrelative(order, index, sortedOrders.length)}
                      </span>

                      <div className="min-w-[180px] flex-1">
                        <p className="font-bold text-[#0B1938]">{order.buyerName}</p>
                        <p className="mt-0.5 font-mono text-[11px] font-semibold text-[#1D5BFF]">
                          {order.code}
                        </p>
                      </div>

                      <div className="hidden min-w-[170px] text-xs text-slate-500 sm:block">
                        <p className="inline-flex items-center gap-1">
                          <Phone className="h-3 w-3 text-slate-400" />
                          {order.buyerPhone || "Sin teléfono"}
                        </p>
                        <p className="mt-0.5 inline-flex items-center gap-1">
                          <Users className="h-3 w-3 text-slate-400" />
                          {tickets.length || 0} asistente(s)
                        </p>
                      </div>

                      <div className="min-w-[110px] text-right">
                        <p className="font-display text-lg font-black text-[#0B1938]">
                          {money(order.total)}
                        </p>
                        <p className="text-[10px] font-medium uppercase tracking-wider text-slate-400">
                          {new Date(order.createdAt).toLocaleDateString("es-PE", { timeZone: "America/Lima" })}
                        </p>
                      </div>

                      <span
                        className={`rounded-full border px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider ${
                          STATUS_CLASSES[order.status] ?? STATUS_CLASSES.PENDING
                        }`}
                      >
                        {STATUS_LABELS[order.status] ?? order.status}
                      </span>

                      <ChevronDown
                        className={`h-5 w-5 shrink-0 text-slate-400 transition-transform ${
                          isOpen ? "rotate-180" : ""
                        }`}
                      />
                    </button>

                    {isOpen && (
                      <div className="border-t border-gray-100 bg-[#F9FAFC] p-4 sm:p-6">
                        {/* Datos de la compra */}
                        <div className="mb-5 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                          <div className="rounded-2xl border border-gray-200 bg-white p-3 shadow-sm">
                            <p className="text-[9px] font-bold uppercase tracking-widest text-slate-400">
                              Fecha y hora de compra
                            </p>
                            <p className="mt-1 text-xs font-semibold text-[#0B1938]">
                              {new Date(order.createdAt).toLocaleString("es-PE", {
                                timeZone: "America/Lima",
                              })}
                            </p>
                          </div>
                          <div className="rounded-2xl border border-gray-200 bg-white p-3 shadow-sm">
                            <p className="text-[9px] font-bold uppercase tracking-widest text-slate-400">
                              Plan de pago
                            </p>
                            <p className="mt-1 text-xs font-semibold text-[#0B1938]">
                              {order.paymentType === "HALF" || order.paymentPlan === "HALF"
                                ? "Adelanto 50%"
                                : order.paymentType === "CUSTOM" || order.paymentPlan === "CUSTOM"
                                ? "Pago personalizado"
                                : "Pago total"}
                            </p>
                          </div>
                          <div className="rounded-2xl border border-gray-200 bg-white p-3 shadow-sm">
                            <p className="text-[9px] font-bold uppercase tracking-widest text-slate-400">
                              Monto cobrado
                            </p>
                            <p className="mt-1 text-xs font-semibold text-[#0B1938]">
                              {money(order.amountPaid)}
                            </p>
                          </div>
                          <div className="rounded-2xl border border-gray-200 bg-white p-3 shadow-sm">
                            <p className="text-[9px] font-bold uppercase tracking-widest text-slate-400">
                              Contacto
                            </p>
                            <p className="mt-1 flex items-center gap-1 text-xs font-semibold text-[#0B1938]">
                              <Mail className="h-3 w-3 text-slate-400" />
                              <span className="truncate">{order.buyerEmail}</span>
                            </p>
                            <p className="mt-1 flex items-center gap-1 text-[11px] text-slate-500">
                              <CreditCard className="h-3 w-3 text-slate-400" />
                              DNI: {order.buyerDocument || "—"}
                            </p>
                          </div>
                        </div>

                        {/* Asistentes / Acompañantes */}
                        <div className="mb-5">
                          <h4 className="mb-2 text-[10px] font-bold uppercase tracking-widest text-slate-400">
                            Compradores y acompañantes ({tickets.length})
                          </h4>
                          {tickets.length === 0 ? (
                            <p className="rounded-2xl border border-gray-200 bg-white p-3 shadow-sm text-xs text-slate-500">
                              Esta compra no emite tickets (reserva o consumo).
                            </p>
                          ) : (
                            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                              {tickets.map((ticket: any) => (
                                <div
                                  key={ticket.id}
                                  className="rounded-2xl border border-gray-200 bg-white p-3 shadow-sm"
                                >
                                  <p className="flex items-center gap-1.5 text-xs font-bold text-[#0B1938]">
                                    <User className="h-3.5 w-3.5 text-[#1D5BFF]" />
                                    {ticket.ownerName}
                                  </p>
                                  <p className="mt-1 text-[10px] text-slate-500">
                                    {ticket.zone?.name || "Consumo general"}
                                  </p>
                                  <p className="mt-1 font-mono text-[10px] text-slate-400">
                                    {ticket.code}
                                  </p>
                                  <span
                                    className={`mt-1.5 inline-flex rounded-full px-2 py-0.5 text-[9px] font-bold uppercase ${
                                      ticket.status === "USED"
                                        ? "bg-amber-50 text-amber-700"
                                        : ticket.status === "CANCELLED"
                                        ? "bg-rose-50 text-rose-600"
                                        : "bg-emerald-50 text-emerald-700"
                                    }`}
                                  >
                                    {ticket.status === "USED"
                                      ? "Ya ingresó"
                                      : ticket.status === "CANCELLED"
                                      ? "Cancelado"
                                      : "Válido"}
                                  </span>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>

                        {/* Detalle de ítems y entregas */}
                        <div className="mb-5">
                          <h4 className="mb-2 text-[10px] font-bold uppercase tracking-widest text-slate-400">
                            Detalle de la compra / entregas
                          </h4>
                          <div className="space-y-2">
                            {(order.items ?? []).map((item: any) => {
                              const totalDelivered = (item.deliveryLogs ?? []).reduce(
                                (acc: number, log: any) =>
                                  acc + (log.quantityDelivered ?? 0),
                                0
                              );
                              const isFull = totalDelivered >= item.quantity;
                              const productName = item.zone
                                ? item.zone.name
                                : item.product?.catalogItem?.name || "Producto";

                              return (
                                <div
                                  key={item.id}
                                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-gray-200 bg-white p-3 transition-all duration-200 hover:bg-gray-50"
                                >
                                  <div className="flex items-center gap-2">
                                    <Package
                                      className={`h-4 w-4 ${
                                        isFull ? "text-emerald-600" : "text-slate-400"
                                      }`}
                                    />
                                    <p className="text-sm font-medium text-slate-800">
                                      {item.quantity}x {productName}
                                    </p>
                                  </div>
                                  <p
                                    className={`text-xs font-bold ${
                                      isFull ? "text-emerald-600" : "text-amber-600"
                                    }`}
                                  >
                                    {totalDelivered} / {item.quantity} entregados
                                  </p>
                                </div>
                              );
                            })}
                          </div>
                        </div>

                        {/* Escaneo y entregas */}
                        <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
                          <div className="rounded-2xl border border-gray-200 bg-white p-3 shadow-sm text-xs text-slate-600">
                            <p className="mb-1 flex items-center gap-2 font-bold text-[#0B1938]">
                              <ScanLine className="h-4 w-4 text-[#1D5BFF]" />
                              Escaneo de seguridad
                            </p>
                            {firstScan ? (
                              <p className="text-emerald-600">
                                {new Date(firstScan.scannedAt).toLocaleString("es-PE", {
                                  timeZone: "America/Lima",
                                })}{" "}
                                por {firstScan.scannedBy?.name || "Staff"}
                              </p>
                            ) : (
                              <p className="text-amber-600">Aún no ha ingresado</p>
                            )}
                          </div>

                          <div className="rounded-2xl border border-gray-200 bg-white p-3 shadow-sm text-xs text-slate-600">
                            <p className="mb-1 flex items-center gap-2 font-bold text-[#0B1938]">
                              <Clock className="h-4 w-4 text-[#1D5BFF]" />
                              Historial de entregas
                            </p>
                            {deliveredLogs.length === 0 ? (
                              <p className="text-slate-400">No hay entregas registradas aún.</p>
                            ) : (
                              <ul className="space-y-1">
                                {deliveredLogs.map((log: any) => (
                                  <li key={log.id} className="flex flex-wrap items-center gap-1.5">
                                    <CheckCircle2 className="h-3 w-3 text-emerald-500" />
                                    <span>
                                      {new Date(log.deliveredAt).toLocaleString("es-PE", {
                                        timeZone: "America/Lima",
                                      })}
                                    </span>
                                    <span className="text-slate-400">·</span>
                                    <span>{log.waiter?.name || "Mozo"}</span>
                                    <span>entregó {log.quantityDelivered}</span>
                                  </li>
                                ))}
                              </ul>
                            )}
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
