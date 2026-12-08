// app/orden/[code]/page.tsx
import { prisma } from "@/lib/prisma";
import Image from "next/image";
import Link from "next/link";
import { CheckCircle2, MessageCircle, MapPin, Calendar, Clock, ArrowLeft } from "lucide-react";
import { formatPrice } from "@/lib/utils";
import { auth } from "@/auth";
import { isValidOrderAccessToken } from "@/lib/access-tokens";
import { buildCustomerOrderMessage } from "@/lib/payment-proof-message";
import { PUBLIC_WHATSAPP } from "@/lib/contact";
import { PERU_TIME_ZONE } from "@/lib/dates";
import TicketCard from "@/components/ticket/TicketCard";

function PrivateOrderNotice() {
  return (
    <main className="min-h-screen bg-[#0A1F2E] text-white flex items-center justify-center p-6">
      <div className="max-w-md text-center space-y-4">
        <h1 className="text-2xl font-display font-black uppercase">Enlace privado</h1>
        <p className="text-sm text-gray-400">
          Para ver esta orden, inicia sesión con la cuenta del comprador o abre el
          enlace original que recibiste por correo.
        </p>
        <Link
          href="/login"
          className="inline-flex items-center justify-center rounded-xl bg-[#C5A059] px-5 py-2.5 text-sm font-bold text-[#0A1F2E]"
        >
          Iniciar sesión
        </Link>
      </div>
    </main>
  );
}

export default async function OrderPage({
  params,
  searchParams,
}: {
  params: Promise<{ code: string }>;
  searchParams: Promise<{ k?: string }>;
}) {
  const { code } = await params;
  const { k } = await searchParams;

    const order = await prisma.order.findUnique({
    where: { code },
    include: {
      event: {
        include: {
          venue: true, // <-- AGREGAMOS ESTO
        }
      },
      items: {
        include: {
          zone: true,
          product: {
            include: {
              catalogItem: true
            }
          },
        },
      },
      tickets: {
        include: {
          zone: true,
        },
      },
    },
  });

  if (!order) {
    return <PrivateOrderNotice />;
  }

  // Solo el dueño (sesión), el staff o quien posea el enlace firmado
  // enviado al comprador puede ver los datos privados de la orden.
  const session = await auth();
  const staffRoles = new Set(["SUPERADMIN", "COORDINATOR", "SCANNER", "WAITER"]);
  const isStaff = !!session?.user && staffRoles.has(session.user.role);
  const hasValidLink = isValidOrderAccessToken(code, k);
  const sessionEmail = session?.user?.email?.toLowerCase();
  const isOwner =
    !!session?.user &&
    (order.userId === session.user.id ||
      (!!sessionEmail && order.buyerEmail?.toLowerCase() === sessionEmail));

  if (!isStaff && !hasValidLink && !isOwner) {
    return <PrivateOrderNotice />;
  }

  const whatsappNumber = PUBLIC_WHATSAPP;
  const isBalancePending = order.status === "PENDING_BALANCE";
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
  const total = Number(order.total);
  const storedInitial = Number(order.initialPaymentAmount ?? 0);
  const initialPaymentAmount =
    storedInitial > 0
      ? storedInitial
      : paymentType === "HALF"
      ? Math.round((total / 2) * 100) / 100
      : 0;
  // Compatibilidad con órdenes legadas: PAID implica total cobrado y
  // PENDING_BALANCE implica que el pago inicial acordado ya fue recibido.
  const rawAmountPaid = Number(order.amountPaid);
  // Mismo criterio que el detalle del admin/coordinador: en pagos parciales
  // mostramos el monto declarado por el cliente aunque el comprobante aún
  // esté pendiente de validación (nunca S/ 0.00).
  const amountPaid =
    order.status === "PAID"
      ? total
      : paymentType !== "FULL"
      ? Math.max(rawAmountPaid, initialPaymentAmount)
      : rawAmountPaid;
  const pendingBalance = Math.max(total - amountPaid, 0);
  // Si el evento desactivó la validación de contabilidad, el pedido se
  // confirma directamente y no se solicita comprobante al cliente.
  const requiresAccountingValidation =
    order.event.requireAccountingValidation !== false;
  const amountPaidPercent =
    total > 0 ? Math.min(100, Math.round((amountPaid / total) * 100)) : 0;
  const hasPendingBalance = pendingBalance > 0.009;
  // Datos para el mensaje de WhatsApp del comprobante:
  // monto que declara el cliente y si corresponde a su primer pago.
  const proofAmountPaid =
    order.status === "PAID"
      ? total
      : rawAmountPaid > 0.009
      ? paymentType !== "FULL"
        ? Math.max(rawAmountPaid, initialPaymentAmount)
        : rawAmountPaid
      : paymentType !== "FULL"
      ? initialPaymentAmount
      : order.status === "PENDING_BALANCE"
      ? 0
      : total;
  const proofOrderItems = order.items.map((item) => ({
    quantity: item.quantity,
    name:
      item.product?.customName?.trim() ||
      item.product?.catalogItem?.name ||
      item.zone?.name ||
      (item.type === "PRODUCT" ? "Consumo" : "Entrada"),
  }));
  const eventDate = new Date(order.event.startsAt).toLocaleDateString("es-PE", {
    timeZone: PERU_TIME_ZONE,
  });
  const eventTime = new Date(order.event.startsAt).toLocaleTimeString("es-PE", {
    timeZone: PERU_TIME_ZONE,
    hour: "2-digit",
    minute: "2-digit",
  });
  const ticketCards = order.tickets.map((ticket) => ({
    code: ticket.code,
    orderCode: order.code,
    ownerName: ticket.ownerName,
    zoneName: ticket.zone?.name ?? "General",
    accessModel: order.event.accessModel as
      | "TICKETED"
      | "FREE_ENTRY"
      | "RESERVATION",
    eventTitle: order.event.title,
    eventDate,
    eventTime,
    venueName: order.event.venue?.name || "GHL Lago Titicaca",
    eventImage:
      order.event.posterImage ||
      order.event.coverImage ||
      "/images/fondo-hotel.jpg",
    qrPayload: ticket.qrPayload,
    status: ticket.status as "VALID" | "USED" | "CANCELLED",
  }));
  const waMessage = encodeURIComponent(
    buildCustomerOrderMessage({
      orderCode: order.code,
      total,
      amountPaid: proofAmountPaid,
      items: proofOrderItems,
    })
  );
  const waLink = `https://wa.me/${whatsappNumber.replace(/[^0-9]/g, "")}?text=${waMessage}`;

  return (
    <main className="min-h-screen bg-[#0A1F2E] text-white py-16 px-6 font-sans">
      <div className="max-w-4xl mx-auto">
        
        {/* Botón Volver */}
        <Link href="/" className="inline-flex items-center gap-2 text-sm font-bold text-gray-400 hover:text-white uppercase tracking-wider mb-8 transition-colors">
          <ArrowLeft className="w-4 h-4" /> Volver al Inicio
        </Link>

        {/* Estado de la Orden */}
        <div className="bg-[#111E2A] border border-white/10 p-8 shadow-2xl mb-8 flex flex-col md:flex-row items-center justify-between gap-6 relative overflow-hidden">
          <div className="absolute top-0 left-0 w-full h-1 bg-[#C5A059]" />
          
          <div className="flex items-center gap-4">
            <div className="bg-green-500/10 p-4 rounded-full">
              <CheckCircle2 className="w-8 h-8 text-green-500" />
            </div>
            <div>
              <p className="text-xs font-bold text-gray-400 uppercase tracking-widest mb-1">Estado</p>
              <h1 className="text-2xl font-display font-black text-white uppercase tracking-tight">
                {order.status === "PAID"
                  ? "Orden Pagada"
                  : order.event.accessModel === "RESERVATION" &&
                    order.paymentValidatedAt
                  ? "Reserva Confirmada"
                  : isBalancePending
                  ? "Reserva con Saldo Pendiente"
                  : "Orden Generada"}
              </h1>
            </div>
          </div>

          <div className="text-center md:text-right">
            <p className="text-xs font-bold text-gray-400 uppercase tracking-widest mb-1">Código de Orden</p>
            <p className="font-mono text-xl text-[#C5A059] font-bold">{order.code}</p>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          
          {/* Resumen de Compra */}
          <div className="lg:col-span-2 space-y-8">
            <div className="bg-[#111E2A] border border-white/10 p-6 md:p-8">
              <h2 className="text-xl font-display font-bold text-white mb-6 border-b border-white/10 pb-4 uppercase tracking-wide">Resumen de Compra</h2>
              
              {/* Evento */}
              <div className="flex gap-4 mb-8">
                <div className="w-24 h-32 relative overflow-hidden shrink-0">
                  <Image src={order.event.posterImage || order.event.coverImage || "/images/fondo-hotel.jpg"} alt={order.event.title} fill className="object-cover" />
                </div>
                <div>
                  <h3 className="text-2xl font-display font-black text-white uppercase">{order.event.title}</h3>
                  <p className="text-sm text-gray-400 mt-2 flex items-center gap-2"><Calendar className="w-4 h-4 text-[#C5A059]" /> {new Date(order.event.startsAt).toLocaleDateString("es-PE", { timeZone: PERU_TIME_ZONE })}</p>
                  <p className="text-sm text-gray-400 mt-1 flex items-center gap-2"><Clock className="w-4 h-4 text-[#C5A059]" /> {new Date(order.event.startsAt).toLocaleTimeString("es-PE", { timeZone: PERU_TIME_ZONE, hour: '2-digit', minute:'2-digit'})}</p>
                  <p className="text-sm text-gray-400 mt-1 flex items-center gap-2"><MapPin className="w-4 h-4 text-[#C5A059]" /> {order.event.venue?.name || "GHL Lago Titicaca"} </p>
                </div>
              </div>  

              {/* Ítems */}
              <div className="space-y-3 border-t border-white/10 pt-6">
                {order.items.map((item) => (
                  <div key={item.id} className="flex justify-between items-center text-sm py-2 border-b border-white/5 last:border-0">
                    <div>
                      <p className="text-white font-medium">{item.quantity}x {item.zone ? item.zone.name : item.product?.catalogItem.name}</p>
                      <p className="text-gray-500 text-xs">S/ {Number(item.unitPrice).toFixed(2)} c/u</p>
                    </div>
                    <p className="text-white font-bold">S/ {Number(item.subtotal).toFixed(2)}</p>
                  </div>
                ))}
              </div>

              <div className="mt-6 pt-6 border-t border-white/10 flex justify-between items-center">
                <span className="text-gray-400 font-bold uppercase tracking-widest text-sm">Total</span>
                <span className="text-3xl font-display font-black text-[#C5A059]">{formatPrice(Number(order.total))}</span>
              </div>

              {(isBalancePending || amountPaid > 0) && (
                <>
                  <div className="mt-3 flex justify-between items-center text-sm">
                    <span className="text-gray-400 font-bold uppercase tracking-widest text-xs">
                      {paymentType === "FULL"
                        ? "Pagado"
                        : `Pagado (${amountPaidPercent}%)`}
                    </span>
                    <span className="font-bold text-emerald-400">{formatPrice(amountPaid)}</span>
                  </div>
                  <div className="mt-1 flex justify-between items-center text-sm">
                    <span className="text-gray-400 font-bold uppercase tracking-widest text-xs">
                      Saldo pendiente
                    </span>
                    <span className="font-black text-[#C5A059]">{formatPrice(pendingBalance)}</span>
                  </div>
                </>
              )}
            </div>
          </div>

          {/* Panel Lateral de Acciones */}
          <div className="lg:col-span-1">
            <div className="bg-[#111E2A] border border-white/10 p-6 sticky top-8">
              <h3 className="text-sm font-bold text-white uppercase tracking-widest mb-4 border-b border-white/10 pb-3">Siguiente Paso</h3>
              <p className="text-sm text-gray-400 mb-6">
                {order.status === "PAID"
                  ? "Tu pago está confirmado. Tus entradas con QR ya están disponibles en esta página y en tu correo."
                  : paymentType === "EVENT"
                  ? `Reservaste tu lugar sin pago online. Debes cancelar ${formatPrice(total)} al ingresar al evento.`
                  : order.event.accessModel === "RESERVATION"
                  ? `Tu lugar está reservado. Debes cancelar ${formatPrice(total)} al ingresar al evento.`
                  : isBalancePending
                  ? `Tu reserva está confirmada con el ${amountPaidPercent}% pagado. Debes pagar ${formatPrice(pendingBalance)} en la puerta del evento para completar tu orden.`
                  : requiresAccountingValidation
                  ? "Para confirmar tu orden, envía el comprobante de pago a nuestro ejecutivo por WhatsApp."
                  : "Tu pedido está registrado. Confirmaremos tu pago y te enviaremos los códigos QR por correo y WhatsApp."}
              </p>

              {paymentType !== "EVENT" &&
                order.event.accessModel !== "RESERVATION" &&
                requiresAccountingValidation && (
                <a
                  href={waLink}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full flex items-center justify-center gap-2 bg-[#25D366] hover:bg-[#1EBE5D] text-white font-bold text-xs uppercase tracking-widest py-4 transition-colors shadow-lg"
                >
                  <MessageCircle className="w-5 h-5" /> Enviar Comprobante
                </a>
              )}

              <div className="mt-8 pt-6 border-t border-white/10">
                <h4 className="text-xs font-bold text-gray-500 uppercase tracking-widest mb-3">Datos del Cliente</h4>
                <p className="text-sm text-white font-medium">{order.buyerName}</p>
                <p className="text-xs text-gray-400">{order.buyerEmail}</p>
                <p className="text-xs text-gray-400">{order.buyerPhone}</p>
                <p className="text-xs text-gray-400 mt-1">DNI: {order.buyerDocument}</p>
              </div>
            </div>
          </div>

        </div>

        {/* Tickets (QR renderizado con el diseño oficial) */}
        {ticketCards.length > 0 && (
          <section className="mt-10">
            <div className="mb-5 flex flex-col sm:flex-row sm:items-end sm:justify-between gap-2 border-b border-white/10 pb-4">
              <div>
                <h2 className="text-xl font-display font-bold text-white uppercase tracking-wide">
                  {order.event.accessModel === "FREE_ENTRY"
                    ? "Tu Voucher de Consumo"
                    : "Tus Entradas"}
                </h2>
                <p className="text-sm text-gray-400 mt-1">
                  Presenta este QR en la puerta del evento. También puedes abrirlo desde tu correo o WhatsApp.
                </p>
              </div>
              <span
                className={`inline-flex w-fit items-center rounded-full border px-3 py-1 text-[10px] font-bold uppercase tracking-widest ${
                  hasPendingBalance
                    ? "border-[#C5A059]/40 bg-[#C5A059]/10 text-[#C5A059]"
                    : "border-emerald-400/30 bg-emerald-400/10 text-emerald-300"
                }`}
              >
                {hasPendingBalance ? "Saldo pendiente" : "Pago completo"}
              </span>
            </div>

            {hasPendingBalance && (
              <div className="mb-6 rounded-xl border border-[#C5A059]/40 bg-[#C5A059]/10 p-4 text-sm text-[#E8D9B5]">
                <p className="mb-1 text-xs font-bold uppercase tracking-widest text-[#C5A059]">
                  Saldo pendiente: {formatPrice(pendingBalance)}
                </p>
                <p>
                  Tu reserva está confirmada con el {amountPaidPercent}% pagado.
                  Este QR ya es válido para ingresar; el saldo restante se paga
                  en la puerta del evento.
                </p>
              </div>
            )}

            <div className="space-y-6">
              {ticketCards.map((ticket) => (
                <TicketCard key={ticket.code} ticket={ticket} />
              ))}
            </div>
          </section>
        )}
      </div>
    </main>
  );
}