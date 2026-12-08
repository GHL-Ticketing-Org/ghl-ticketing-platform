// app/page.tsx
import { prisma } from "@/lib/prisma";
import HomeClient from "./HomeClient";
import {
  HOME_FEED_KEY,
  parseGaleriaFeed,
  type GaleriaFeedItem,
} from "@/lib/galeria-feed";

// La portada se renderiza en cada petición. Con `revalidate`/prerender, el
// `new Date()` quedaba congelado en el momento del build y se podía servir
// una portada vacía ("No hay eventos disponibles") aunque existieran eventos
// futuros publicados.
export const dynamic = "force-dynamic";

export default async function HomePage() {
  // Filtro de fecha: comparación directa contra la hora actual del sistema.
  // No se usa getPeruDate() ni ninguna conversión de zona horaria.
  const now = new Date();

  let events: any[] = [];

  try {
    // 1. Traer SOLO eventos futuros (sin zonas: el Home no las usa)
    events = await prisma.event.findMany({
      where: {
        status: "PUBLISHED",
        startsAt: { gte: now },
      },
      select: {
        id: true,
        title: true,
        slug: true,
        startsAt: true,
        bannerImage: true,
        posterImage: true,
        badge: true,
        type: true,
        artists: true,
      },
      orderBy: [
        { startsAt: "asc" },
        { id: "asc" },
      ],
    });

    if (events.length === 0) {
      console.warn(
        `[HomePage] Sin eventos PUBLISHED con startsAt >= ${now.toISOString()}`
      );
    }
  } catch (error) {
    console.error("[HomePage] Error cargando eventos:", error);
    events = [];
  }

  // Feed visual del Home (se abre en un modal sin salir de la portada).
  let feedItems: GaleriaFeedItem[] = [];
  try {
    const feedContent = await prisma.siteContent.findUnique({
      where: { key: HOME_FEED_KEY },
    });
    feedItems = parseGaleriaFeed(feedContent?.content);
  } catch (error) {
    console.error("[HomePage] Error cargando el feed de galería:", error);
  }

  const heroEvents = events.slice(0, 5);
  const nextEvent = events[0] || null;
  const featuredEvents = events.slice(0, 3);

  // Agrupar por mes (solo los futuros)
  const eventsByMonth = events.reduce((acc: Record<string, any[]>, event) => {
    const date = new Date(event.startsAt);
    const monthYear = date.toLocaleDateString("es-PE", { timeZone: "America/Lima", month: "long", year: "numeric" });
    const formattedMonth = monthYear.charAt(0).toUpperCase() + monthYear.slice(1);
    if (!acc[formattedMonth]) acc[formattedMonth] = [];
    acc[formattedMonth].push(event);
    return acc;
  }, {});

  return (
    <HomeClient
      heroEvents={heroEvents}
      nextEvent={nextEvent}
      featuredEvents={featuredEvents}
      eventsByMonth={eventsByMonth}
      feedItems={feedItems}
    />
  );
}
