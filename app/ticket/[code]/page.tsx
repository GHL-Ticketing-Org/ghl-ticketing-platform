// app/ticket/[code]/page.tsx
"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import TicketCard, { type TicketCardData } from "@/components/ticket/TicketCard";

type TicketData = TicketCardData;

export default function TicketViewPage({
  params,
  searchParams,
}: {
  params: Promise<{ code: string }>;
  searchParams: Promise<{ k?: string }>;
}) {
  const [ticket, setTicket] = useState<TicketData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // 1. Cargar datos del ticket (la API exige sesión, dueño o token de enlace)
  useEffect(() => {
    async function fetchTicket() {
      try {
        const [{ code }, query] = await Promise.all([params, searchParams]);
        const token = query?.k ? `?k=${encodeURIComponent(query.k)}` : "";
        // { cache: "no-store" } evita que el navegador guarde datos privados.
        const res = await fetch(`/api/ticket/${code}${token}`, { cache: "no-store" });
        const data = await res.json().catch(() => null);

        if (!res.ok) {
          setError(data?.error || "No pudimos cargar este ticket.");
          return;
        }

        setTicket(data as TicketData);
      } catch {
        setError("No pudimos cargar este ticket.");
      } finally {
        setLoading(false);
      }
    }
    fetchTicket();
  }, [params, searchParams]);

  if (loading) return <div className="min-h-screen bg-[#09090B] flex items-center justify-center text-white">Cargando ticket...</div>;
  if (error) {
    return (
      <main className="min-h-screen bg-[#09090B] flex items-center justify-center p-6 text-center text-white">
        <div className="max-w-md space-y-4">
          <h1 className="text-xl font-bold">Acceso al ticket</h1>
          <p className="text-sm text-gray-400">{error}</p>
          <a
            href="/login"
            className="inline-flex items-center justify-center rounded-lg bg-[#C5A059] px-5 py-2.5 text-sm font-bold text-[#0A1F2E]"
          >
            Iniciar sesión
          </a>
        </div>
      </main>
    );
  }
  if (!ticket) return <div className="min-h-screen bg-[#09090B] flex items-center justify-center text-white">Ticket no encontrado</div>;

  return (
    <main className="min-h-screen bg-[#09090B] flex items-center justify-center p-4 relative overflow-hidden">
      {/* Fondo desenfocado del evento */}
      <div className="absolute inset-0 z-0">
        <Image src={ticket.eventImage} alt="Fondo" fill className="object-cover blur-3xl opacity-20" />
        <div className="absolute inset-0 bg-black/60" />
      </div>

      <TicketCard ticket={ticket} />
    </main>
  );
}
