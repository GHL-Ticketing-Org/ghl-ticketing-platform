// app/coordinador/ordenes/[code]/page.tsx
import { prisma } from "@/lib/prisma";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  ArrowLeft,
  CheckCircle2,
  User,
  Mail,
  Phone,
  CreditCard,
  Calendar,
  Send,
  Ban,
  CalendarCheck,
} from "lucide-react";
import AccountingModal from "@/components/admin/AccountingModal";
import RefundOrderModal from "@/components/admin/RefundOrderModal";
import ConfirmPaymentButton from "@/components/admin/ConfirmPaymentButton";
import ConfirmReservationButton from "@/components/admin/ConfirmReservationButton";
import FinalBalanceButton from "@/components/admin/FinalBalanceButton";
import ManualBackupActions from "@/components/admin/ManualBackupActions";
import { buildOrderUrl, buildTicketUrl } from "@/lib/access-tokens";
import { getPublicAppUrl } from "@/lib/app-url";
import { buildTicketMessageParts } from "@/lib/ticket-message";

// Las Server Actions de esta página (confirmPayment / confirmFinalBalance)
// esperan al bot de WhatsApp: Render Free puede tardar ~50 s en despertar.
export const maxDuration = 60;

export default async function CoordinadorOrderDetail({
  params,
}: {
  params: Promise<{ code: string }>;
}) {
  const { code } = await params;

  const order = await prisma.order.findUnique({
    where: { code },
    include: {
      items: {
        include: {
          zone: true,
          product: {
            include: {
              catalogItem: true,
            },
          },
        },
      },
      event: {
        include: {
          venue: true,
        },
      },
      tickets: { include: { zone: true } },
    },
  });

  if (!order) notFound();

  // ✅ Verificar si el correo fue enviado (para mostrar badge informativo)
  const emailLog = await prisma.emailLog.findFirst({
    where: { orderId: order.id, template: "tickets-link" },
    orderBy: { createdAt: "desc" },
  });

  const isPending = order.status === "PENDING" || order.status === "AWAITING_CONFIRMATION";
  const isPendingBalance = order.status === "PENDING_BALANCE";
  const isPaid = order.status === "PAID";
  const isCancelledOrRefunded = order.status === "REFUNDED" || order.status === "CANCELLED";
  const paymentType =
    order.paymentType === "CUSTOM" ||
    order.paymentType === "HALF" ||
    order.paymentType === "EVENT"
      ? order.paymentType
      : order.paymentPlan === "CUSTOM" ||
        order.paymentPlan === "HALF" ||
        order.paymentPlan === "EVENT"
      ? order.paymentPlan
      : "FULL";
  const totalAmount = Number(order.total);
  const storedInitial = Number(order.initialPaymentAmount ?? 0);
  const initialPaymentAmount =
    storedInitial > 0
      ? storedInitial
      : paymentType === "HALF"
      ? Math.round((totalAmount / 2) * 100) / 100
      : 0;
  const rawAmountPaid = Number(order.amountPaid);
  // Monto realmente cobrado/declarado. En pagos parciales (50% o
  // personalizado) usamos el monto acordado en el checkout aunque el
  // comprobante aún esté pendiente de validación: así el detalle nunca
  // muestra S/ 0.00 cuando el cliente ya declaró cuánto pagó.
  const amountPaid =
    order.status === "PAID"
      ? totalAmount
      : isCancelledOrRefunded
      ? rawAmountPaid
      : paymentType !== "FULL"
      ? Math.max(rawAmountPaid, initialPaymentAmount)
      : rawAmountPaid;
  const pendingBalance = Math.max(totalAmount - amountPaid, 0);

  // Datos para las opciones de respaldo manual (copiar mensaje/enlace y ticket).
  const manualTickets = order.tickets.map((ticket) => ({
    code: ticket.code,
    label:
      order.event.accessModel === "FREE_ENTRY"
        ? "Voucher de Consumo"
        : ticket.zone?.name ?? "Entrada",
    url: buildTicketUrl(ticket.code),
  }));
  const manualOrderUrl = buildOrderUrl(order.code);
  const appUrl = getPublicAppUrl();
  // Mismo texto que envía el bot (lib/ticket-message.ts): Parte 1 + Parte 2.
  const manualMessage = buildTicketMessageParts({
    buyerName: order.buyerName,
    status: order.status,
    paymentType,
    paymentPlan: paymentType,
    total: totalAmount,
    amountPaid,
    items: order.items,
    isFreeEntry: order.event.accessModel === "FREE_ENTRY",
    accessModel: order.event.accessModel,
    eventTitle: order.event.title,
    tickets: manualTickets.map((ticket) => ({
      code: ticket.code,
      label: ticket.label,
      url: `${appUrl}${ticket.url}`,
    })),
    orderUrl: `${appUrl}${manualOrderUrl}`,
  }).full;
  // El respaldo manual solo se habilita después del primer envío.
  const hasSentTickets = Boolean(order.paidAt || order.paymentValidatedAt);
  // Reserva sin pago online (accessModel RESERVATION o pago 100% en puerta).
  const isReservationOrder =
    order.event.accessModel === "RESERVATION" || paymentType === "EVENT";
  // paymentValidatedAt sella la reserva confirmada (amountPaid sigue en 0).
  const reservationConfirmed =
    isReservationOrder && Boolean(order.paymentValidatedAt);
  // Regla de validación configurada en el evento: si está desactivada, el
  // pago se confirma directamente sin el Paso 1 de contabilidad.
  const requiresAccountingValidation =
    order.event.requireAccountingValidation !== false;
  // En pagos parciales el enlace correcto es la orden/reserva; cuando la
  // orden ya está pagada al 100% el enlace es el del ticket.
  const manualLinkIsPartial = paymentType !== "FULL" && order.status !== "PAID";

  // Fechas exactas de pago (hora de Lima, no solo la fecha de creación).
  // paymentValidatedAt conserva el primer pago (adelanto); paidAt es el
  // pago final cuando se cobra el saldo en puerta.
  const advancePaymentAt =
    paymentType !== "FULL"
      ? order.paymentValidatedAt ?? order.paidAt
      : order.paidAt ?? order.paymentValidatedAt;
  const finalPaymentAt =
    isPaid &&
    paymentType !== "FULL" &&
    order.paidAt &&
    (!order.paymentValidatedAt ||
      order.paidAt.getTime() !== order.paymentValidatedAt.getTime())
      ? order.paidAt
      : null;

  // Porcentaje realmente cobrado/declarado (13% en un pago personalizado).
  const amountPaidPercent =
    totalAmount > 0
      ? Math.min(100, Math.round((amountPaid / totalAmount) * 100))
      : 0;
  // Monto y % del pago acordado para el badge del plan personalizado.
  const agreedAmount = initialPaymentAmount > 0 ? initialPaymentAmount : amountPaid;
  const badgeAmount = isPaid ? totalAmount : agreedAmount;
  const badgePercent =
    totalAmount > 0
      ? Math.min(100, Math.round((badgeAmount / totalAmount) * 100))
      : 0;
  const paymentBadge =
    paymentType === "FULL"
      ? {
          label: "Pago Total",
          className: "bg-emerald-50 text-emerald-700 border-emerald-200",
        }
      : paymentType === "HALF"
      ? {
          label: "Adelanto 50%",
          className: "bg-blue-50 text-blue-700 border-blue-200",
        }
      : {
          label: `Pago Personalizado (${badgePercent}% - S/ ${badgeAmount.toFixed(2)})`,
          className: "bg-amber-50 text-amber-700 border-amber-200",
        };

  return (
    <div className="p-6 md:p-10 max-w-[1000px] mx-auto">
      <div className="mb-8">
        <Link
          href="/coordinador"
          className="text-xs font-bold text-slate-500 hover:text-[#1D5BFF] uppercase tracking-wider flex items-center gap-2 mb-5 transition-colors"
        >
          <ArrowLeft className="w-4 h-4" /> Volver al Panel
        </Link>
        <div className="flex flex-col sm:flex-row sm:justify-between sm:items-end gap-4 border-b border-gray-200 pb-6">
          <div>
            <h1 className="text-2xl sm:text-3xl font-display font-black text-[#0B1938] uppercase tracking-tight">
              Orden {order.code}
            </h1>
            <p className="text-slate-500 mt-1 font-medium text-sm">
              Creada el {new Date(order.createdAt).toLocaleString("es-PE", { timeZone: "America/Lima" })}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`inline-block px-4 py-2 rounded-full border font-bold text-[10px] uppercase tracking-widest ${paymentBadge.className}`}
            >
              {paymentBadge.label}
            </span>
            {isPending && (
              <span className="inline-block px-4 py-2 rounded-full bg-amber-50 text-amber-700 border border-amber-200 font-bold text-[10px] uppercase tracking-widest">
                Pendiente de Pago
              </span>
            )}
            {isPendingBalance && (
              <span className="inline-block px-4 py-2 rounded-full bg-orange-50 text-orange-700 border border-orange-200 font-bold text-[10px] uppercase tracking-widest">
                Saldo Pendiente en Puerta
              </span>
            )}
            {isPaid && (
              <span className="inline-block px-4 py-2 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 font-bold text-[10px] uppercase tracking-widest">
                Pagada / Confirmada
              </span>
            )}
            {isCancelledOrRefunded && (
              <span className="inline-block px-4 py-2 rounded-full bg-rose-50 text-rose-600 border border-rose-200 font-bold text-[10px] uppercase tracking-widest">
                {order.status === "REFUNDED" ? "Reembolsada" : "Cancelada"}
              </span>
            )}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="md:col-span-1 space-y-6">
          <div className="bg-white border border-gray-200 p-6 shadow-sm rounded-2xl">
            <h2 className="text-lg font-display font-bold text-[#0B1938] mb-4 flex items-center gap-2 border-b border-gray-200 pb-3">
              <User className="w-5 h-5 text-[#1D5BFF]" /> Cliente
            </h2>
            <div className="space-y-4 text-sm">
              <div>
                <p className="text-slate-400 uppercase text-[10px] font-bold tracking-widest mb-1">
                  Nombre
                </p>
                <p className="text-slate-800 font-medium">{order.buyerName}</p>
              </div>
              <div>
                <p className="text-slate-400 uppercase text-[10px] font-bold tracking-widest mb-1">
                  Email
                </p>
                <p className="text-slate-800 flex items-center gap-2 font-medium break-all">
                  <Mail className="w-4 h-4 text-slate-400 shrink-0" /> {order.buyerEmail}
                </p>
              </div>
              <div>
                <p className="text-slate-400 uppercase text-[10px] font-bold tracking-widest mb-1">
                  Teléfono
                </p>
                <p className="text-slate-800 flex items-center gap-2 font-medium">
                  <Phone className="w-4 h-4 text-slate-400" /> {order.buyerPhone || "—"}
                </p>
              </div>
              <div>
                <p className="text-slate-400 uppercase text-[10px] font-bold tracking-widest mb-1">
                  Documento
                </p>
                <p className="text-slate-800 flex items-center gap-2 font-medium">
                  <CreditCard className="w-4 h-4 text-slate-400" /> {order.buyerDocument || "—"}
                </p>
              </div>
            </div>
          </div>
        </div>

        <div className="md:col-span-2 space-y-6">
          <div className="bg-white border border-gray-200 p-6 shadow-sm rounded-2xl">
            <h2 className="text-lg font-display font-bold text-[#0B1938] mb-4 flex items-center gap-2 border-b border-gray-200 pb-3">
              <Calendar className="w-5 h-5 text-[#1D5BFF]" /> Detalle del Evento
            </h2>
            <p className="text-[#0B1938] font-bold text-lg">{order.event.title}</p>
            <p className="text-slate-500 text-sm font-medium">
              {new Date(order.event.startsAt).toLocaleDateString("es-PE", { timeZone: "America/Lima" })} •{" "}
              {order.event.venue?.name || "GHL Lago Titicaca"}
            </p>

            <div className="mt-6 border-t border-gray-200 pt-4">
              <h3 className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-3">
                Tickets y Productos
              </h3>
              <div className="space-y-2">
                {order.items.map((item) => (
                  <div
                    key={item.id}
                    className="flex justify-between items-center text-sm py-2 border-b border-gray-100 last:border-0"
                  >
                    <div>
                      <p className="text-slate-800 font-medium">
                        {item.quantity}x{" "}
                        {item.zone ? item.zone.name : item.product?.catalogItem.name}
                      </p>
                      <p className="text-slate-400 text-[10px]">
                        S/ {Number(item.unitPrice).toFixed(2)} c/u
                      </p>
                    </div>
                    <p className="text-[#0B1938] font-bold">S/ {Number(item.subtotal).toFixed(2)}</p>
                  </div>
                ))}
              </div>
            </div>

            <div className="mt-4 pt-4 border-t border-gray-200 flex justify-between items-center">
              <span className="text-slate-500 font-bold uppercase tracking-widest text-xs">
                Total
              </span>
              <span className="text-3xl font-display font-black text-[#0B1938]">
                S/ {Number(order.total).toFixed(2)}
              </span>
            </div>

            <div className="mt-3 flex justify-between items-center text-xs">
              <span className="text-slate-400 font-bold uppercase tracking-widest">
                {paymentType === "FULL" ? "Pagado" : `Pagado (${amountPaidPercent}%)`}
              </span>
              <span className="font-bold text-emerald-600">
                S/ {amountPaid.toFixed(2)}
              </span>
            </div>
            {pendingBalance > 0.009 && (
              <div className="mt-1 flex justify-between items-center text-xs">
                <span className="text-slate-400 font-bold uppercase tracking-widest">
                  Saldo pendiente
                </span>
                <span className="font-bold text-[#C5A059]">
                  S/ {pendingBalance.toFixed(2)}
                </span>
              </div>
            )}
            {advancePaymentAt && (
              <div className="mt-1 flex justify-between items-center text-xs">
                <span className="text-slate-400 font-bold uppercase tracking-widest">
                  {paymentType === "FULL" ? "Fecha de pago" : "Fecha de adelanto"}
                </span>
                <span className="font-bold text-slate-700 text-right">
                  {new Date(advancePaymentAt).toLocaleString("es-PE", {
                    timeZone: "America/Lima",
                  })}
                </span>
              </div>
            )}
            {finalPaymentAt && (
              <div className="mt-1 flex justify-between items-center text-xs">
                <span className="text-slate-400 font-bold uppercase tracking-widest">
                  Pago del saldo final
                </span>
                <span className="font-bold text-slate-700 text-right">
                  {new Date(finalPaymentAt).toLocaleString("es-PE", {
                    timeZone: "America/Lima",
                  })}
                </span>
              </div>
            )}
          </div>

          {/* ACCIONES DE COORDINADOR */}
          {isPending && (
            <div className="bg-white border border-gray-200 p-6 shadow-sm rounded-2xl space-y-6">
              {!isReservationOrder && (
                <>
                  {/* PASO 1: CONTABILIDAD (solo si el evento lo exige) */}
                  {requiresAccountingValidation && (
                    <>
                      <div>
                        <h3 className="text-[#0B1938] font-bold mb-2 flex items-center gap-2">
                          <Send className="w-5 h-5 text-[#1D5BFF]" /> Paso 1: Solicitar Validación a
                          Contabilidad
                        </h3>
                        <p className="text-slate-500 text-sm mb-4 font-medium">
                          Adjunta el comprobante para que el equipo contable valide el abono en cuenta
                          bancaria.
                        </p>
                        <AccountingModal
                          order={{
                            id: order.id,
                            code: order.code,
                            buyerName: order.buyerName,
                            buyerDocument: order.buyerDocument || "",
                            total: Number(order.total),
                            eventTitle: order.event.title,
                          }}
                        />
                      </div>

                      <div className="border-t border-gray-200" />
                    </>
                  )}

                  {/* CONFIRMAR PAGO */}
                  <div>
                    <h3 className="text-[#0B1938] font-bold mb-2 flex items-center gap-2">
                      <CheckCircle2 className="w-5 h-5 text-[#1D5BFF]" />{" "}
                      {requiresAccountingValidation
                        ? "Paso 2: Confirmar Pago"
                        : "Confirmar Pago"}
                    </h3>
                    <p className="text-slate-500 text-sm mb-4 font-medium">
                      {requiresAccountingValidation
                        ? "Una vez que contabilidad dé el visto bueno, confirma aquí para enviar los códigos QR y los tickets por correo."
                        : "La validación de contabilidad está desactivada para este evento. Confirma el pago directamente para enviar los códigos QR y los tickets por correo."}
                    </p>
                    <ConfirmPaymentButton
                      orderId={order.id}
                      orderCode={order.code}
                      buyerEmail={order.buyerEmail}
                      accessModel={order.event.accessModel}
                    />
                  </div>
                </>
              )}

              {isReservationOrder && !reservationConfirmed && (
                <div>
                  <h3 className="text-[#0B1938] font-bold mb-2 flex items-center gap-2">
                    <CalendarCheck className="w-5 h-5 text-[#C5A059]" /> Confirmar Reserva
                  </h3>
                  <p className="text-slate-500 text-sm mb-4 font-medium">
                    El cliente reservó sin pagar. Al confirmar, su lugar queda asegurado y se
                    envía el pase con el enlace de la reserva. No se registra ningún pago:
                    el monto se cobra en la puerta.
                  </p>
                  <ConfirmReservationButton
                    orderId={order.id}
                    orderCode={order.code}
                    buyerEmail={order.buyerEmail}
                  />
                </div>
              )}

              <div className="border-t border-gray-200 pt-4">
                <ManualBackupActions
                  orderCode={order.code}
                  message={manualMessage}
                  orderUrl={manualOrderUrl}
                  tickets={manualTickets}
                  enabled={hasSentTickets}
                  isPartial={manualLinkIsPartial}
                />
              </div>

              <div className="border-t border-gray-200 pt-4">
                <RefundOrderModal
                  orderId={order.id}
                  orderCode={order.code}
                  orderTotal={Number(order.total)}
                  backPath="/coordinador"
                />
              </div>
            </div>
          )}

          {isPendingBalance && (
            <div className="bg-orange-50 border border-orange-200 p-6 shadow-sm rounded-2xl space-y-5">
              <div>
                <h3 className="text-orange-800 font-bold mb-2 flex items-center gap-2">
                  <CheckCircle2 className="w-5 h-5 text-orange-600" /> Cobrar Saldo en Puerta
                </h3>
                <p className="text-orange-700/90 text-sm font-medium">
                  {paymentType === "EVENT"
                    ? "El cliente reservó y debe pagar el 100% al ingresar. Primero confirma la reserva para sellar su lugar y enviar el pase; el cobro se registra después."
                    : "El cliente realizó un pago parcial. Los QRs ya fueron emitidos y enviados; al cobrar el saldo la orden quedará pagada en su totalidad."}
                </p>
              </div>

              <div className="bg-white border border-orange-200 rounded-xl p-4 space-y-2 text-sm">
                <div className="flex justify-between">
                  <span className="text-slate-500 font-medium">Total de la orden</span>
                  <span className="font-bold text-[#0B1938]">
                    S/ {Number(order.total).toFixed(2)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500 font-medium">
                    {paymentType === "FULL" ? "Pagado" : `Pagado (${amountPaidPercent}%)`}
                  </span>
                  <span className="font-bold text-emerald-600">
                    S/ {amountPaid.toFixed(2)}
                  </span>
                </div>
                <div className="flex justify-between border-t border-gray-100 pt-2">
                  <span className="text-slate-600 font-bold uppercase text-[11px] tracking-widest">
                    Saldo pendiente
                  </span>
                  <span className="font-black text-[#C5A059] text-lg">
                    S/ {pendingBalance.toFixed(2)}
                  </span>
                </div>
              </div>

              {isReservationOrder && !reservationConfirmed && (
                <div className="rounded-xl border border-[#C5A059]/40 bg-white p-4">
                  <p className="mb-1 text-[11px] font-bold uppercase tracking-widest text-[#A9822F]">
                    Paso 1 · Confirmar la reserva y enviar el pase
                  </p>
                  <p className="mb-3 text-[11px] font-medium text-slate-500">
                    El monto pagado seguirá en S/ 0.00; el saldo se cobra en puerta.
                  </p>
                  <ConfirmReservationButton
                    orderId={order.id}
                    orderCode={order.code}
                    buyerEmail={order.buyerEmail}
                  />
                </div>
              )}

              {isReservationOrder && reservationConfirmed && (
                <p className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-bold text-emerald-700">
                  Reserva confirmada. Si el cliente no recibió el pase, reenvíalo desde el
                  Respaldo Manual.
                </p>
              )}

              <FinalBalanceButton
                orderId={order.id}
                orderCode={order.code}
                pendingBalance={pendingBalance}
                buyerEmail={order.buyerEmail}
              />

              <ManualBackupActions
                orderCode={order.code}
                message={manualMessage}
                orderUrl={manualOrderUrl}
                tickets={manualTickets}
                enabled={hasSentTickets}
                isPartial={manualLinkIsPartial}
              />

              <div className="border-t border-orange-200 pt-4">
                <RefundOrderModal
                  orderId={order.id}
                  orderCode={order.code}
                  orderTotal={amountPaid}
                  backPath="/coordinador"
                />
              </div>
            </div>
          )}

          {isPaid && (
            <div className="space-y-4">
              <div className="bg-emerald-50 border border-emerald-200 p-6 text-center rounded-2xl">
                <CheckCircle2 className="w-10 h-10 text-emerald-600 mx-auto mb-2" />
                <h3 className="text-emerald-700 font-bold text-lg">Orden Confirmada</h3>
                <p className="text-emerald-700/80 text-sm mt-1 font-medium">
                  Los tickets y QRs han sido validados y enviados a este cliente.
                </p>
              </div>

              {/* Badge de estado del correo */}
              {emailLog && (
                <div className={`p-4 rounded-xl border flex items-start gap-3 ${
                  emailLog.status === "SENT"
                    ? "bg-blue-50 border-blue-200"
                    : emailLog.status === "FAILED"
                    ? "bg-amber-50 border-amber-200"
                    : "bg-gray-50 border-gray-200"
                }`}>
                  <Mail className={`w-5 h-5 shrink-0 mt-0.5 ${
                    emailLog.status === "SENT" ? "text-blue-600" :
                    emailLog.status === "FAILED" ? "text-amber-600" : "text-slate-400"
                  }`} />
                  <div>
                    <p className={`font-bold text-sm ${
                      emailLog.status === "SENT" ? "text-blue-700" :
                      emailLog.status === "FAILED" ? "text-amber-700" : "text-slate-500"
                    }`}>
                      {emailLog.status === "SENT" && `Correo enviado a ${order.buyerEmail}`}
                      {emailLog.status === "FAILED" && "El correo no pudo enviarse (se reintentará automáticamente)"}
                      {emailLog.status === "PENDING" && "Correo en cola de envío..."}
                    </p>
                    {emailLog.status === "SENT" && emailLog.sentAt && (
                      <p className="text-blue-600/70 text-xs mt-0.5">
                        Enviado el {new Date(emailLog.sentAt).toLocaleString("es-PE", { timeZone: "America/Lima" })}
                      </p>
                    )}
                    {emailLog.status === "FAILED" && emailLog.error && (
                      <p className="text-amber-700/80 text-xs mt-0.5 font-mono break-all">
                        {emailLog.error}
                      </p>
                    )}
                  </div>
                </div>
              )}

              <ManualBackupActions
                orderCode={order.code}
                message={manualMessage}
                orderUrl={manualOrderUrl}
                tickets={manualTickets}
                enabled={hasSentTickets}
                isPartial={manualLinkIsPartial}
              />

              {/* Botón de Reembolso para Coordinador */}
              <div className="bg-red-50 border border-red-200 p-5 rounded-2xl">
                <h3 className="text-red-700 font-bold mb-1 flex items-center gap-2 text-sm">
                  <Ban className="w-4 h-4 text-red-600" /> Anular Orden y Reembolsar
                </h3>
                <p className="text-red-600/80 text-xs mb-4 font-medium">
                  Cancela la orden, anula los tickets asociados y regresa la disponibilidad al aforo general. Quedará registrado en auditoría.
                </p>
                <RefundOrderModal
                  orderId={order.id}
                  orderCode={order.code}
                  orderTotal={Number(order.total)}
                  backPath="/coordinador"
                />
              </div>
            </div>
          )}

          {isCancelledOrRefunded && (
            <div className="bg-red-50 border border-red-200 p-6 text-center rounded-2xl">
              <Ban className="w-10 h-10 text-red-600 mx-auto mb-2" />
              <h3 className="text-red-700 font-bold text-lg">
                Orden {order.status === "REFUNDED" ? "Reembolsada" : "Cancelada"}
              </h3>
              <p className="text-red-600/80 text-sm mt-1 font-medium">
                Esta orden fue dada de baja. El aforo fue devuelto a la zona correspondiente.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
