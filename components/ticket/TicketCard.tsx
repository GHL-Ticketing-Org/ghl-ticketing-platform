// components/ticket/TicketCard.tsx
// ============================================================
// DISEÑO OFICIAL DEL TICKET (una sola fuente de verdad).
// Lo usan:
//  + /ticket/[code]  (vista pública del ticket)
//  + /orden/[code]   (reserva con pago parcial: el QR se muestra
//                     aunque todavía exista saldo pendiente)
// ============================================================
"use client";

import { useEffect, useRef } from "react";
import QRCodeStyling from "qr-code-styling";
import Image from "next/image";
import { Calendar, MapPin } from "lucide-react";

export type TicketCardData = {
  code: string;
  orderCode?: string;
  ownerName: string;
  zoneName: string;
  accessModel?: "TICKETED" | "FREE_ENTRY" | "RESERVATION";
  eventTitle: string;
  eventDate: string;
  eventTime?: string;
  venueName: string;
  eventImage: string;
  qrPayload: string;
  status: "VALID" | "USED" | "CANCELLED";
};

export default function TicketCard({
  ticket,
  className = "",
}: {
  ticket: TicketCardData;
  className?: string;
}) {
  const qrRef = useRef<HTMLDivElement>(null);

  // QR con el logo de GHL en el centro (mismo diseño que el correo).
  useEffect(() => {
    if (!qrRef.current) return;

    const qrCode = new QRCodeStyling({
      width: 500,
      height: 500,
      data: ticket.qrPayload,
      image: "/images/logo-ghl.png",
      margin: 10,
      qrOptions: { errorCorrectionLevel: "H" },
      imageOptions: { crossOrigin: "anonymous", margin: 5, imageSize: 0.3 },
      dotsOptions: { color: "#09090B", type: "rounded" },
      backgroundOptions: { color: "#ffffff" },
      cornersSquareOptions: { color: "#E63946", type: "extra-rounded" },
      cornersDotOptions: { color: "#E63946" },
    });

    qrRef.current.innerHTML = "";
    qrCode.append(qrRef.current);

    return () => {
      if (qrRef.current) qrRef.current.innerHTML = "";
    };
  }, [ticket.qrPayload]);

  const isValid = ticket.status === "VALID";
  const eventLine = [ticket.eventDate, ticket.eventTime]
    .filter(Boolean)
    .join(" • ");

  return (
    <div
      className={`relative z-10 w-full max-w-sm md:max-w-4xl flex flex-col md:flex-row bg-[#141414] rounded-3xl overflow-hidden border border-white/10 shadow-2xl ${className}`}
    >
      {/* === LADO IZQUIERDO: INFO DEL EVENTO === */}
      <div className="flex-1 flex flex-col relative min-h-[400px] md:min-h-[550px]">
        {/* Foto del evento */}
        <div className="absolute inset-0 z-0">
          <Image src={ticket.eventImage} alt="Evento" fill className="object-cover" />
          <div className="absolute inset-0 bg-gradient-to-t from-[#141414] via-[#141414]/60 to-transparent" />
        </div>

        {/* Etiqueta de estado */}
        <div
          className={`absolute top-4 right-4 z-10 px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider ${
            isValid ? "bg-primary text-white" : "bg-gray-500 text-white"
          }`}
        >
          {isValid ? "Válido" : ticket.status === "CANCELLED" ? "Cancelado" : "Usado"}
        </div>

        {/* Textos sobre la foto */}
        <div className="relative z-10 mt-auto p-6 md:p-8">
          <h1 className="text-3xl md:text-5xl font-display font-bold text-white uppercase leading-none mb-3">
            {ticket.eventTitle}
          </h1>
          <p className="text-gray-300 text-sm md:text-base flex items-center gap-2 mb-1">
            <Calendar className="w-4 h-4 text-primary" /> {eventLine}
          </p>
          <p className="text-gray-300 text-sm md:text-base flex items-center gap-2">
            <MapPin className="w-4 h-4 text-primary" /> {ticket.venueName}
          </p>
        </div>
      </div>

      {/* === LÍNEA DE CORTE (TALÓN) === */}
      <div className="relative flex md:flex-col items-center justify-center md:w-0 z-20">
        <div className="w-6 h-6 rounded-full bg-[#09090B] absolute -top-3 md:top-0 md:-left-3"></div>
        <div className="w-6 h-6 rounded-full bg-[#09090B] absolute -bottom-3 md:bottom-0 md:-left-3"></div>
        <div className="w-full md:w-px md:h-full border-t-2 md:border-t-0 md:border-l-2 border-dashed border-white/20 mx-2 md:mx-0 md:my-4"></div>
      </div>

      {/* === LADO DERECHO: QR Y DATOS DEL TITULAR === */}
      <div className="flex-1 flex flex-col bg-[#0A0A0A] md:w-1/2">
        {/* QR (con logo arriba y más grande) */}
        <div className="p-6 md:p-8 flex flex-col items-center justify-center flex-grow bg-gradient-to-br from-white to-gray-100">
          {/* Logo de GHL arriba del QR */}
          <div className="flex items-center gap-1 mb-4">
            <span className="text-3xl font-display font-black text-black tracking-tighter">GHL</span>
            <span className="text-xs font-bold text-primary tracking-widest uppercase mt-1">Titicaca</span>
          </div>

          {/* Contenedor del QR */}
          <div className="w-56 h-56 md:w-72 md:h-72 flex items-center justify-center">
            <div
              ref={qrRef}
              style={{ width: "100%", height: "100%" }}
              className="[&>canvas]:!w-full [&>canvas]:!h-full [&>svg]:!w-full [&>svg]:!h-full"
            />
          </div>

          {/* Código del ticket */}
          <p className="text-black font-mono font-bold mt-4 text-sm md:text-base tracking-widest">
            {ticket.code}
          </p>

          {ticket.orderCode && (
            <div className="mt-3 w-full max-w-[260px] rounded-xl border border-[#E2E8F0] bg-white px-4 py-2.5 text-center">
              <p className="text-[9px] font-bold uppercase tracking-[0.2em] text-slate-400">
                N.º de Orden
              </p>
              <p className="mt-0.5 font-mono text-sm font-black tracking-wider text-[#0B1938]">
                {ticket.orderCode}
              </p>
            </div>
          )}

          {!isValid && (
            <div className="mt-2 text-red-500 font-bold text-center text-sm">
              {ticket.status === "CANCELLED"
                ? "Este ticket está cancelado"
                : "Este ticket ya fue escaneado"}
            </div>
          )}
        </div>

        {/* Talón inferior (datos del titular) */}
        <div className="p-6 bg-[#141414] border-t border-white/10 text-center">
          <p className="text-xs text-gray-500 uppercase tracking-widest mb-1">A nombre de</p>
          <p className="font-bold text-white text-lg">{ticket.ownerName}</p>
          <p className="text-xs text-gray-400 mt-1">
            {ticket.accessModel === "FREE_ENTRY"
              ? "Voucher de Consumo"
              : `Zona: ${ticket.zoneName}`}
          </p>
        </div>
      </div>
    </div>
  );
}
