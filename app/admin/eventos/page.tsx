// app/admin/eventos/page.tsx
import { prisma } from "@/lib/prisma";
import Link from "next/link";
import { Plus, Edit, Calendar, MapPin, Ticket } from "lucide-react";
import EventStatusSelect from "@/components/admin/EventStatusSelect";

export const dynamic = "force-dynamic";

export default async function AdminEventsPage() {
  const events = await prisma.event.findMany({
    orderBy: { createdAt: "desc" },
    include: {
      zones: {
        where: { isActive: true },
        select: { soldCount: true, capacity: true },
      },
    },
  });

  return (
    <div className="p-6 md:p-10 max-w-[1600px] mx-auto">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-10">
        <div>
          <h1 className="text-4xl font-display font-black text-[#0B1938] uppercase tracking-tight">Gestión de Eventos</h1>
          <p className="text-slate-500 mt-2 font-medium">Crea, edita y supervisa la cartelera de eventos.</p>
        </div>
        <Link 
          href="/admin/eventos/crear" 
          className="inline-flex items-center gap-2 bg-[#0F4C81] hover:bg-[#C5A059] text-white px-6 py-3 font-bold text-xs uppercase tracking-widest transition-all shadow-lg"
        >
          <Plus className="w-5 h-5" /> Crear Evento
        </Link>
      </div>

      <div className="bg-white border border-gray-200 rounded-3xl overflow-hidden flex flex-col shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-gray-50 text-slate-500 text-[10px] uppercase tracking-widest border-b border-gray-200">
                <th className="p-5 font-bold">Evento</th>
                <th className="p-5 font-bold">Fecha</th>
                <th className="p-5 font-bold">Estado</th>
                <th className="p-5 font-bold">Aforo</th>
                <th className="p-5 font-bold text-right">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {events.length === 0 ? (
                <tr>
                  <td colSpan={5} className="p-10 text-center text-slate-500">
                    No hay eventos creados aún. Haz clic en "Crear Evento" para empezar.
                  </td>
                </tr>
              ) : (
                events.map((event) => {
                  const soldCount = event.zones.reduce(
                    (sum, zone) => sum + (zone.soldCount ?? 0),
                    0
                  );
                  const isSoldOut =
                    event.status === "SOLD_OUT" ||
                    (event.maxCapacity > 0 && soldCount >= event.maxCapacity) ||
                    (event.zones.length > 0 &&
                      event.zones.every(
                        (zone) => zone.capacity <= zone.soldCount
                      ));

                  return (
                  <tr key={event.id} className="hover:bg-gray-50 transition-all duration-200 group">
                    <td className="p-5">
                      <div className="flex items-center gap-4">
                        <div className="w-12 h-16 bg-gray-100 overflow-hidden shrink-0 border border-gray-200 rounded-xl">
                          <img 
                            src={event.posterImage || event.coverImage || "/images/fondo-hotel.jpg"} 
                            alt={event.title} 
                            className="w-full h-full object-cover"
                            loading="lazy"
                          />
                        </div>
                        <div>
                          <p className="font-bold text-[#0B1938] text-base">{event.title}</p>
                          <p className="text-xs text-slate-400 font-mono mt-1">/{event.slug}</p>
                        </div>
                      </div>
                    </td>
                    <td className="p-5 text-sm text-slate-600">
                      <div className="flex items-center gap-2">
                        <Calendar className="w-4 h-4 text-[#C5A059]" />
                        {new Date(event.startsAt).toLocaleDateString("es-PE", { timeZone: "America/Lima", day: '2-digit', month: 'short', year: 'numeric' })}
                        {event.isRecurring && event.endsAt && (
                          <span className="text-xs text-slate-400">
                            → {new Date(event.endsAt).toLocaleDateString("es-PE", { timeZone: "America/Lima", day: '2-digit', month: 'short' })}
                          </span>
                        )}
                      </div>
                      {event.isRecurring && event.recurringDays && (
                        <p className="mt-1 text-[10px] font-bold uppercase tracking-wider text-[#1D5BFF]">
                          {event.recurringDays}
                        </p>
                      )}
                    </td>
                    <td className="p-5">
                      <EventStatusSelect
                        eventId={event.id}
                        initialStatus={event.status}
                        soldOut={isSoldOut}
                      />
                    </td>
                    <td className="p-5">
                      <div className="flex items-center gap-2 text-sm text-slate-600">
                        <Ticket className="w-4 h-4 text-[#C5A059]" />
                        <span>
                          <strong className={isSoldOut ? "text-rose-600" : "text-[#0B1938]"}>
                            {soldCount}
                          </strong>{" "}
                          / {event.maxCapacity} pers.
                        </span>
                      </div>
                    </td>
                    <td className="p-5 text-right">
                      <div className="flex justify-end gap-2">
                        <Link 
                          href={`/eventos/${event.slug}`} 
                          className="p-2 rounded-xl text-slate-500 hover:text-[#1D5BFF] bg-gray-50 hover:bg-blue-50 border border-gray-200 transition-all duration-200"
                          title="Ver en la web"
                        >
                          <MapPin className="w-4 h-4" />
                        </Link>
                        <Link 
                          href={`/admin/eventos/${event.id}`} 
                          className="inline-flex items-center gap-2 text-xs font-bold uppercase text-slate-700 bg-white hover:bg-[#1D5BFF] hover:text-white px-4 py-2 rounded-xl transition-all duration-200 border border-gray-200 hover:border-[#1D5BFF]"
                        >
                          <Edit className="w-4 h-4" /> Editar
                        </Link>
                      </div>
                    </td>
                  </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}