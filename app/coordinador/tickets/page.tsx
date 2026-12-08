// app/coordinador/tickets/page.tsx
import { prisma } from "@/lib/prisma";
import CoordinadorTicketsTable, {
  type CoordinadorTicketRow,
} from "./CoordinadorTicketsTable";

export const dynamic = "force-dynamic";

export default async function CoordinadorTicketsPage() {
  const tickets = await prisma.ticket.findMany({
    // Evitamos el join completo con Order/Event: la tabla no los usa.
    select: {
      id: true,
      code: true,
      ownerName: true,
      status: true,
      scannedAt: true,
      zone: { select: { name: true } },
    },
    orderBy: { scannedAt: "desc" },
    take: 100,
  });

  const rows: CoordinadorTicketRow[] = tickets.map((ticket) => ({
    id: ticket.id,
    code: ticket.code,
    ownerName: ticket.ownerName,
    zoneName: ticket.zone.name,
    status: ticket.status,
    scannedAt: ticket.scannedAt ? ticket.scannedAt.toISOString() : null,
  }));

  return (
    <div className="p-4 sm:p-6 md:p-10 max-w-[1600px] mx-auto">
      <CoordinadorTicketsTable tickets={rows} />
    </div>
  );
}
