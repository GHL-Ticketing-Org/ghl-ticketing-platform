// app/eventos/page.tsx
import { prisma } from "@/lib/prisma";
import EventsClient from "./EventsClient";

export const dynamic = "force-dynamic";

export default async function EventosPage() {
  const events = await prisma.event.findMany({
    where: {
      status: "PUBLISHED",
    },
    orderBy: {
      startsAt: "asc",
    },
    include: {
      zones: {
        where: { isActive: true },
        orderBy: { price: "asc" },
        take: 1,
      },
    },
  });

  const plainEvents = events.map((event) => ({
    ...event,
    zones: event.zones.map((zone) => ({
      ...zone,
      price: Number(zone.price),
    })),
  }));

  return <EventsClient events={plainEvents} />;
}