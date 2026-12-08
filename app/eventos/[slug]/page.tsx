// app/eventos/[slug]/page.tsx
import { prisma } from "@/lib/prisma";
import { formatPrice } from "@/lib/utils";
import Image from "next/image";
import { notFound } from "next/navigation";
import dynamic from "next/dynamic";
import {
  Calendar,
  MapPin,
  ChevronLeft,
  ShieldCheck,
  Info,
  CreditCard,
  Music,
  ChevronDown,
  Utensils,
} from "lucide-react";
import Link from "next/link";
import HeaderEvent from "@/components/HeaderEvent";
import PublicFooter from "@/components/PublicFooter";
import EventProductGrid from "@/components/ticketing/EventProductGrid";
import EventAvailabilityWatcher from "@/components/ticketing/EventAvailabilityWatcher";
import { HeroCheckoutFade, MobileCheckoutBar } from "./CheckoutMotion";
import { PERU_TIME_ZONE, getPeruParts } from "@/lib/dates";
import { PUBLIC_WHATSAPP } from "@/lib/contact";
import { resolveCategoryLabel } from "@/lib/category-labels";

const CheckoutModal = dynamic(() => import("@/components/ticketing/CheckoutModal"));

// Texto genérico que antes se mostraba como descripción de cada producto.
// Si el admin aún no ha escrito una descripción real, no se muestra nada.
const PRODUCT_PLACEHOLDER = "Producto creado para el evento";

function cleanProductDescription(description?: string | null) {
  const text = description?.trim();
  if (!text || text === PRODUCT_PLACEHOLDER) return undefined;
  return text;
}

export const revalidate = 60;

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const event = await prisma.event.findUnique({ where: { slug } });
  if (!event) return { title: "Evento no encontrado" };
  return {
    title: `${event.title} | GHL Lago Titicaca`,
    description:
      event.description?.substring(0, 160) || "Vive una experiencia inolvidable en el Lago Titicaca.",
    openGraph: { images: [event.bannerImage || event.posterImage || "/images/fondo-hotel.jpg"] },
  };
}

export default async function EventDetailPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;

  const event = await prisma.event.findUnique({
    where: { slug },
    include: {
      zones: { where: { isActive: true }, orderBy: { order: "asc" } },
      // Solo productos activos: al desmarcarlos en el Admin dejan de
      // mostrarse en la página pública y en el checkout.
      products: {
        where: { isActive: true },
        include: { catalogItem: true },
      },
      inventories: true,
      venue: true,
    },
  });

  if (!event || event.status === "DRAFT") notFound();

  const zones = event.zones || [];
  const products = event.products || [];
  const categoryLabels =
    event.categoryLabels &&
    typeof event.categoryLabels === "object" &&
    !Array.isArray(event.categoryLabels)
      ? (event.categoryLabels as Record<string, string>)
      : {};
  const venueName = event.venue?.name || "GHL Lago Titicaca";
  const heroImage = event.bannerImage || event.posterImage || "/images/fondo-hotel.jpg";
  const mapBgImage = "/images/croquis.png";

  // ✅ Detección por accessModel
  const isKermesMode = event.accessModel === "FREE_ENTRY";
  const isReservationMode = event.accessModel === "RESERVATION";
  const isMaintenance = event.isMaintenanceMode === true;

  // ✅ Cálculo de soldOut según accessModel (inventario real)
  const inventorySoldOut = (() => {
    if (isKermesMode) {
      if (products.length === 0) return false;
      // Un ítem se agota cuando su stock propio o el de su categoría/estación
      // llega a 0. La página pública debe reflejar las reposiciones al
      // instante, sin depender de reiniciar la aplicación.
      return products.every((product: any) => {
        const categoryKey =
          product.section || product.catalogItem?.category || "";
        const categoryStock =
          (event.inventories ?? []).find(
            (inv) => inv.category === categoryKey
          )?.stock ?? null;
        const stocks = [product.stock, categoryStock].filter(
          (value): value is number => value !== null && value !== undefined
        );
        return stocks.length > 0 && Math.min(...stocks) <= 0;
      });
    }
    if (isReservationMode) {
      const publicZones = zones.filter((z: any) => !z.isCollaboratorOnly);
      return (
        publicZones.length > 0 &&
        publicZones.every((z: any) => (z.capacity || 0) <= (z.soldCount || 0))
      );
    }
    // TICKETED
    const publicZones = zones.filter((z: any) => !z.isCollaboratorOnly);
    return (
      publicZones.length > 0 &&
      publicZones.every(
        (z: any) => (z.capacity || 0) <= (z.soldCount || 0)
      )
    );
  })();
  // El estado manual SOLD_OUT también bloquea la venta, aunque el admin
  // todavía no haya agotado las zonas. Al ampliar aforo, el backend lo
  // devuelve a PUBLISHED y este flag vuelve a false automáticamente.
  const isSoldOut = event.status === "SOLD_OUT" || inventorySoldOut;

  const getMinPrice = () => {
    if (isKermesMode) {
      return products.length > 0
        ? Math.min(...products.map((p) => Number(p.customPrice || p.catalogItem.basePrice)))
        : 0;
    }
    if (zones.length === 0) return 0;
    
    let min = Infinity;
    // ✅ Cast a any para evitar errores de TypeScript con campos Json
    (zones as any[]).forEach((z) => {
      // Las zonas exclusivas de colaborador no cuentan para el precio
      // "Desde" que ve el público general.
      if (z.isCollaboratorOnly) return;

      const presaleActive = z.presalePrice && z.presaleEndsAt && new Date() < new Date(z.presaleEndsAt);
      
      if (presaleActive && z.presalePrice && Number(z.presalePrice) < min) {
        min = Number(z.presalePrice);
      }
      
      if (z.prices) {
        const pricesObj = z.prices as Record<string, number>;
        Object.values(pricesObj).forEach((p) => {
          if (p < min) min = p;
        });
      } else {
        if (Number(z.price) < min) min = Number(z.price);
      }
    });
    
    return min === Infinity ? 0 : min;
  };

  const minPrice = getMinPrice();

  const modalAddOns = products.map((p) => {
    const categoryKey = p.section || p.catalogItem.category;
    const categoryStock =
      (event.inventories ?? []).find((inv) => inv.category === categoryKey)
        ?.stock ?? null;
    const stockCandidates = [p.stock, categoryStock].filter(
      (value): value is number => value !== null && value !== undefined
    );
    const available =
      stockCandidates.length > 0 ? Math.min(...stockCandidates) : 9999;

    return {
      id: p.id,
      name: p.customName || p.catalogItem.name,
      description: cleanProductDescription(
        p.customDescription ?? p.catalogItem.description
      ),
      price: Number(p.customPrice || p.catalogItem.basePrice),
      collaboratorPrice:
        p.collaboratorPrice !== null && p.collaboratorPrice !== undefined
          ? Number(p.collaboratorPrice)
          : null,
      stock: Math.max(available, 0),
      type: p.catalogItem.category,
    };
  });

  // Agrupa los productos de Kermés por la categoría/estación del evento.
  const kermesSections = (products as any[]).reduce(
    (acc: Record<string, any[]>, product: any) => {
      const key = product.section || product.catalogItem.category;
      if (!acc[key]) acc[key] = [];
      acc[key].push(product);
      return acc;
    },
    {} as Record<string, any[]>
  );

  // Datos serializables para las tarjetas de producto (cliente).
  const productSections = Object.entries(kermesSections).map(
    ([sectionKey, sectionProducts]) => ({
      key: sectionKey,
      label: resolveCategoryLabel(sectionKey, categoryLabels),
      products: (sectionProducts as any[]).map((p) => ({
        id: p.id,
        name: p.customName || p.catalogItem.name,
        description: cleanProductDescription(
          p.customDescription ?? p.catalogItem.description
        ),
        price: Number(p.customPrice || p.catalogItem.basePrice),
        stock: modalAddOns.find((item) => item.id === p.id)?.stock ?? 0,
      })),
    })
  );

  // Rango legible para eventos recurrentes: “Del 1 al 29 de diciembre”.
  const recurringRangeLabel = (() => {
    if (!event.isRecurring) return null;
    const start = new Date(event.startsAt);
    const end = new Date(event.endsAt);
    const startParts = getPeruParts(start);
    const endParts = getPeruParts(end);
    const month = start.toLocaleDateString("es-PE", {
      timeZone: PERU_TIME_ZONE,
      month: "long",
    });
    const sameMonth =
      startParts.month === endParts.month &&
      startParts.year === endParts.year;

    if (sameMonth) {
      return `Del ${startParts.day} al ${endParts.day} de ${month}`;
    }
    return `Del ${start.toLocaleDateString("es-PE", {
      timeZone: PERU_TIME_ZONE,
      day: "numeric",
      month: "long",
    })} al ${end.toLocaleDateString("es-PE", {
      timeZone: PERU_TIME_ZONE,
      day: "numeric",
      month: "long",
    })}`;
  })();

  // ✅ Formatear zonas con tipado explícito (evita error rojo de TS)
  const formattedZones = (zones as any[]).map((z) => {
    let parsedPrices: Record<string, number> | undefined = undefined;
    if (z.prices && typeof z.prices === 'object' && !Array.isArray(z.prices)) {
      parsedPrices = z.prices as Record<string, number>;
    }

    let parsedIncludedItems: { name: string; description: string }[] | null = null;
    if (z.includedItems && Array.isArray(z.includedItems)) {
      parsedIncludedItems = z.includedItems as { name: string; description: string }[];
    }

    return {
      id: z.id,
      name: z.name,
      description: z.description || null,
      price: Number(z.price),
      prices: parsedPrices,
      capacity: z.capacity || 0,
      soldCount: z.soldCount || 0,
      presalePrice: z.presalePrice ? Number(z.presalePrice) : null,
      presaleEndsAt: z.presaleEndsAt,
      isCollaboratorOnly: z.isCollaboratorOnly === true,
      collaboratorPrice:
        z.collaboratorPrice !== null && z.collaboratorPrice !== undefined
          ? Number(z.collaboratorPrice)
          : null,
      includedItems: parsedIncludedItems,
    };
  });

  // Textos dinámicos según modo
  const headerBadge = isMaintenance
    ? "Próximamente"
    : isKermesMode
    ? "Entrada Libre"
    : isReservationMode
    ? "Reserva tu Cupo"
    : event.badge || "Venta Abierta";

  const checkoutButtonText = isKermesMode
    ? "Reservar Consumo"
    : isReservationMode
    ? "Reservar Cupo"
    : "Comprar Entradas";

  return (
    <main className="min-h-screen bg-[#F4F6F8] text-gray-900 pb-20 md:pb-0 overflow-x-hidden font-sans">
      <HeaderEvent />

      {/* HERO */}
      <section className="relative w-full h-[100dvh] min-h-[640px] overflow-hidden flex flex-col md:flex-row">
        <div className="absolute inset-0 z-0">
          <Image
            src={heroImage}
            alt={event.title}
            fill
            priority
            sizes="100vw"
            className="object-cover object-center"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black/95 via-black/50 to-transparent md:hidden" />
        </div>

        <div className="relative z-10 w-full md:w-[55%] h-full flex flex-col justify-end md:justify-center px-5 sm:px-8 md:px-16 pb-16 md:pb-0 pt-28 md:pt-0">
          <div className="absolute inset-0 bg-gradient-to-r from-black/85 via-black/40 to-transparent pointer-events-none -z-10 hidden md:block" />

          <div className="absolute top-20 sm:top-28 left-5 sm:left-8 md:left-12 z-30">
            <Link
              href="/eventos"
              className="inline-flex items-center gap-2 bg-white/10 backdrop-blur-md border border-white/20 px-3.5 py-1.5 sm:px-4 sm:py-2 text-[11px] sm:text-xs font-bold uppercase tracking-widest text-white hover:bg-[#C5A059] hover:border-[#C5A059] transition-colors duration-300 rounded-full"
            >
              <ChevronLeft className="w-4 h-4" /> Volver
            </Link>
          </div>

          <div className="mt-8 md:mt-24 max-w-2xl">
            <div className="inline-block bg-[#C5A059] text-[#0A1F2E] px-3.5 py-1 text-[11px] sm:text-xs font-black tracking-widest uppercase mb-4 sm:mb-6 shadow-lg rounded-sm">
              {headerBadge}
            </div>

            <h1 className="text-4xl sm:text-5xl md:text-6xl lg:text-7xl font-display font-black leading-[1.0] text-white drop-shadow-[0_4px_8px_rgba(0,0,0,0.8)] mb-6 uppercase tracking-tight">
              {event.title}
            </h1>

            <div className="flex flex-col gap-2.5 sm:gap-4 mb-8">
              <div className="flex items-center gap-2.5 text-xs sm:text-sm md:text-base font-bold text-white drop-shadow-md">
                <Calendar className="w-4 h-4 sm:w-5 sm:h-5 text-[#C5A059] shrink-0" />
                <span>
                  {event.isRecurring && recurringRangeLabel
                    ? `${recurringRangeLabel}${
                        event.startTime && event.endTime
                          ? ` · ${event.startTime} - ${event.endTime}`
                          : ""
                      }`.toUpperCase()
                    : new Date(event.startsAt)
                        .toLocaleDateString("es-PE", {
                          timeZone: PERU_TIME_ZONE,
                          weekday: "long",
                          day: "numeric",
                          month: "long",
                        })
                        .toUpperCase()}
                </span>
              </div>
              {event.isRecurring && event.recurringDays && (
                <div className="flex items-center gap-2.5 text-xs sm:text-sm font-bold text-[#C5A059] drop-shadow-md">
                  <Calendar className="w-4 h-4 shrink-0" />
                  <span className="uppercase tracking-wider">{event.recurringDays}</span>
                </div>
              )}
              <div className="flex items-center gap-2.5 text-xs sm:text-sm md:text-base font-bold text-white drop-shadow-md">
                <MapPin className="w-4 h-4 sm:w-5 sm:h-5 text-[#C5A059] shrink-0" />
                <span>{venueName.toUpperCase()}</span>
              </div>
            </div>

            <div className="w-full max-w-md">
              <HeroCheckoutFade>
                {isMaintenance ? (
                  <div className="w-full bg-[#111E2A]/90 border border-amber-500/40 text-amber-300 px-8 py-5 text-sm font-black uppercase tracking-widest rounded-xl flex items-center justify-center gap-3 backdrop-blur-md shadow-2xl">
                    <span className="w-2.5 h-2.5 bg-amber-400 rounded-full animate-ping" />
                    Próximamente
                  </div>
                ) : isSoldOut ? (
                  <button
                    disabled
                    className="w-full bg-gray-500 text-white px-10 py-5 text-sm font-black uppercase tracking-widest cursor-not-allowed opacity-80 flex items-center justify-center gap-2 rounded-xl"
                  >
                    <Info className="w-5 h-5" /> Agotado
                  </button>
                ) : (
                  <CheckoutModal
                    eventId={event.id}
                    eventTitle={event.title}
                    accessModel={event.accessModel as "TICKETED" | "FREE_ENTRY" | "RESERVATION"}
                    allowFullPayment={event.allowFullPayment}
                    allowCustomPayment={event.allowCustomPayment}
                    minCustomPaymentPercent={event.minCustomPaymentPercent}
                    allowSplitPayment={event.allowSplitPayment}
                    allowPayAtEvent={event.allowPayAtEvent}
                    requireAccountingValidation={event.requireAccountingValidation}
                    hasCollaboratorCode={event.hasCollaboratorCode}
                    hasPublicDiscountCode={event.hasPublicDiscountCode}
                    zones={formattedZones}
                    products={modalAddOns}
                    whatsappNumber={PUBLIC_WHATSAPP}
                    triggerText={checkoutButtonText}
                    className="w-full bg-[#C5A059] hover:bg-[#D4B36A] text-[#0A1F2E] px-10 py-5 text-sm font-black uppercase tracking-widest shadow-[0_0_30px_rgba(197,160,89,0.45)] hover:shadow-[0_0_40px_rgba(197,160,89,0.65)] transition-all rounded-xl flex items-center justify-center gap-2"
                  />
                )}
              </HeroCheckoutFade>
            </div>
          </div>
        </div>
      </section>

      {/* STICKY NAV */}
      <div className="sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-gray-200 shadow-sm">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 flex items-center justify-start gap-6 sm:gap-8 overflow-x-auto no-scrollbar">
          <a
            href="#tarifario"
            className="py-3.5 sm:py-4 text-xs font-bold uppercase tracking-widest text-[#0F4C81] border-b-2 border-[#0F4C81] transition-colors whitespace-nowrap"
          >
            {isKermesMode ? "Estaciones" : isReservationMode ? "Reservar" : "Tarifario"}
          </a>
          {event.seatingMapImage && (
            <a
              href="#mapa"
              className="py-3.5 sm:py-4 text-xs font-bold uppercase tracking-widest text-gray-500 hover:text-[#0F4C81] transition-colors whitespace-nowrap border-b-2 border-transparent"
            >
              Mapa
            </a>
          )}
          {event.earlyPassInfo && (
            <a
              href="#adicional"
              className="py-3.5 sm:py-4 text-xs font-bold uppercase tracking-widest text-gray-500 hover:text-[#0F4C81] transition-colors whitespace-nowrap border-b-2 border-transparent"
            >
              Early Pass
            </a>
          )}
          {!isKermesMode && !isReservationMode && products.length > 0 && (
            <a
              href="#menus"
              className="py-3.5 sm:py-4 text-xs font-bold uppercase tracking-widest text-gray-500 hover:text-[#0F4C81] transition-colors whitespace-nowrap border-b-2 border-transparent"
            >
              Menús
            </a>
          )}
          <a
            href="#informacion"
            className="py-3.5 sm:py-4 text-xs font-bold uppercase tracking-widest text-gray-500 hover:text-[#0F4C81] transition-colors whitespace-nowrap border-b-2 border-transparent"
          >
            Información
          </a>
          <a
            href="#terminos"
            className="py-3.5 sm:py-4 text-xs font-bold uppercase tracking-widest text-gray-500 hover:text-[#0F4C81] transition-colors whitespace-nowrap border-b-2 border-transparent"
          >
            Términos
          </a>
        </div>
      </div>

      {/* TARIFARIO */}
      <section id="tarifario" className="relative py-16 sm:py-24 overflow-hidden">
        <div className="absolute inset-0 z-0">
          <Image
            src={mapBgImage}
            alt="Croquis del recinto"
            fill
            sizes="100vw"
            className="object-cover object-center opacity-30"
          />
        </div>
        <div className="absolute inset-0 z-0 bg-[#0F4C81]/85 mix-blend-multiply" />

        <div className="relative max-w-6xl mx-auto px-5 sm:px-6 z-10">
          <div className="mb-10 text-center md:text-left">
            <div className="flex items-center justify-center md:justify-start gap-3 mb-2">
              <span className="w-8 h-[2px] bg-[#C5A059]" />
              <span className="text-xs font-bold text-[#C5A059] uppercase tracking-[0.2em]">
                {isKermesMode ? "Nuestras Estaciones" : isReservationMode ? "Reserva tu Cupo" : "Selecciona tu zona"}
              </span>
            </div>
            <h2 className="text-3xl sm:text-4xl md:text-5xl font-display font-black text-white uppercase tracking-tight drop-shadow-md">
              {isKermesMode ? "Menú del Evento" : isReservationMode ? "Horarios Disponibles" : "Tarifario"}
            </h2>
          </div>

          {isKermesMode ? (
            // MODO KERMES: estaciones agrupadas y tarjetas 100% clickeables
            <EventProductGrid
              sections={productSections}
              eventId={event.id}
              eventTitle={event.title}
              accessModel={event.accessModel as "TICKETED" | "FREE_ENTRY" | "RESERVATION"}
              allowFullPayment={event.allowFullPayment}
              allowCustomPayment={event.allowCustomPayment}
              minCustomPaymentPercent={event.minCustomPaymentPercent}
              allowSplitPayment={event.allowSplitPayment}
              allowPayAtEvent={event.allowPayAtEvent}
              requireAccountingValidation={event.requireAccountingValidation}
              hasCollaboratorCode={event.hasCollaboratorCode}
              hasPublicDiscountCode={event.hasPublicDiscountCode}
              zones={formattedZones}
              products={modalAddOns}
              whatsappNumber={PUBLIC_WHATSAPP}
            />
          ) : (
            // MODO TICKETED / RESERVATION: Zonas
            <div className="grid grid-cols-1 md:grid-cols-3 gap-5 sm:gap-6">
              {formattedZones
                .filter((zone) => !zone.isCollaboratorOnly)
                .map((zone) => {
                const available = Math.max((zone.capacity || 0) - (zone.soldCount || 0), 0);
                const hasMultiplePrices = zone.prices && Object.keys(zone.prices).length > 0;
                const presaleActive = zone.presalePrice && zone.presaleEndsAt && new Date() < new Date(zone.presaleEndsAt);
                const hasIncludedItems = zone.includedItems && Array.isArray(zone.includedItems) && zone.includedItems.length > 0;
                const includedItems = zone.includedItems || [];
                const hasIncludes = Boolean(zone.description) || hasIncludedItems;

                return (
                  <div
                    key={zone.id}
                    className="group relative bg-white border-t-4 border-[#C5A059] p-5 sm:p-6 rounded-2xl shadow-xl hover:shadow-[0_20px_50px_rgba(0,0,0,0.5)] hover:-translate-y-1.5 transition-all duration-300"
                  >
                    <div className="flex justify-between items-start mb-3">
                      <h3 className="font-display font-black text-xl sm:text-2xl text-[#0A1F2E] uppercase tracking-wide group-hover:text-[#0F4C81] transition-colors">
                        {zone.name}
                      </h3>
                      <div
                        className={`w-3 h-3 rounded-full mt-1 ${
                          available > 0
                            ? "bg-green-500 shadow-[0_0_8px_rgba(34,197,94,0.6)]"
                            : "bg-red-500"
                        }`}
                      />
                    </div>

                    {/* Precio con preventa si aplica */}
                    {hasMultiplePrices ? (
                      <div className="mb-5 space-y-1">
                        {Object.entries(zone.prices!).map(([type, price]) => (
                          <div key={type} className="flex justify-between items-center text-sm">
                            <span className="text-gray-500 uppercase font-bold text-[10px] tracking-wider">
                              {type}
                            </span>
                            <span className="font-display font-black text-[#C5A059] text-lg sm:text-xl">
                              {formatPrice(price)}
                            </span>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="mb-5">
                        {presaleActive && zone.presalePrice ? (
                          <div className="flex items-center gap-2 flex-wrap">
                            <p className="text-3xl sm:text-4xl font-display font-black text-[#C5A059]">
                              {formatPrice(Number(zone.presalePrice))}
                            </p>
                            <p className="text-lg text-gray-400 line-through">
                              {formatPrice(Number(zone.price))}
                            </p>
                            <span className="text-[9px] font-black text-white bg-[#C5A059] px-2 py-0.5 rounded uppercase">
                              Preventa
                            </span>
                          </div>
                        ) : (
                          <p className="text-3xl sm:text-4xl font-display font-black text-[#C5A059]">
                            {formatPrice(Number(zone.price))}
                          </p>
                        )}
                      </div>
                    )}

                    {/* Acordeón de "Qué incluye" */}
                    {hasIncludes && (
                      <details className="mb-4 border-t border-gray-100 pt-3">
                        <summary className="cursor-pointer text-xs font-bold text-[#0F4C81] uppercase tracking-wider flex items-center gap-1 list-none">
                          <Utensils className="w-3.5 h-3.5 text-[#C5A059]" />
                          ¿Qué incluye esta entrada?
                          <ChevronDown className="w-3 h-3 ml-auto" />
                        </summary>
                        {zone.description && (
                          <p className="mt-3 whitespace-pre-line text-[11px] leading-relaxed text-gray-600">
                            {zone.description}
                          </p>
                        )}
                        {hasIncludedItems && (
                          <ul className="mt-3 space-y-1.5 pl-3 border-l-2 border-[#C5A059]/50">
                            {includedItems.map((item, i) => (
                              <li key={i} className="text-[11px]">
                                <span className="font-bold text-[#0A1F2E] uppercase block">{item.name}</span>
                                <span className="text-gray-500 leading-relaxed">{item.description}</span>
                              </li>
                            ))}
                          </ul>
                        )}
                      </details>
                    )}

                    <div className="flex items-center justify-between border-t border-gray-100 pt-3.5">
                      <span
                        className={`text-xs font-bold uppercase tracking-wider ${
                          available > 0 ? "text-[#0F4C81]" : "text-red-500"
                        }`}
                      >
                        {available > 0 ? `${available} disponibles` : "Agotado"}
                      </span>
                      {available > 0 && available < 20 && (
                        <span className="text-[10px] font-black text-[#0F4C81] bg-[#C5A059]/20 px-2 py-0.5 rounded-sm animate-pulse border border-[#C5A059]/30">
                          ¡Últimas!
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* CAJA DE RESERVA INTERMEDIA */}
          <div className="mt-10 sm:mt-12 flex flex-col md:flex-row justify-center items-center gap-4 sm:gap-6 bg-white/10 backdrop-blur-md border border-white/20 p-5 sm:p-6 rounded-2xl shadow-xl">
            <div className="flex items-center gap-2 text-xs sm:text-sm font-bold text-white">
              <ShieldCheck className="w-5 h-5 text-[#C5A059]" />
              {isReservationMode ? "Reserva segura · Pago en local" : "Compra 100% Segura con Validación Inmediata"}
            </div>

            {isMaintenance ? (
              <div className="bg-[#0A1F2E]/90 border border-amber-500/40 text-amber-300 px-8 py-3.5 sm:py-4 text-xs sm:text-sm font-black uppercase tracking-widest rounded-xl flex items-center gap-2 shadow-lg">
                <span className="w-2 h-2 bg-amber-400 rounded-full animate-ping" />
                Próximamente
              </div>
            ) : isSoldOut ? (
              <button
                disabled
                className="bg-gray-500 text-white px-8 py-3.5 text-xs sm:text-sm font-black uppercase tracking-widest cursor-not-allowed opacity-80 rounded-xl"
              >
                Agotado
              </button>
            ) : (
              <CheckoutModal
                eventId={event.id}
                eventTitle={event.title}
                accessModel={event.accessModel as "TICKETED" | "FREE_ENTRY" | "RESERVATION"}
                allowFullPayment={event.allowFullPayment}
                allowCustomPayment={event.allowCustomPayment}
                minCustomPaymentPercent={event.minCustomPaymentPercent}
                allowSplitPayment={event.allowSplitPayment}
                allowPayAtEvent={event.allowPayAtEvent}
                requireAccountingValidation={event.requireAccountingValidation}
                hasCollaboratorCode={event.hasCollaboratorCode}
                hasPublicDiscountCode={event.hasPublicDiscountCode}
                zones={formattedZones}
                products={modalAddOns}
                whatsappNumber={PUBLIC_WHATSAPP}
                triggerText={checkoutButtonText}
                className="w-full md:w-auto bg-[#C5A059] hover:bg-white text-[#0F4C81] px-8 py-3.5 sm:py-4 text-xs sm:text-sm font-black uppercase tracking-widest shadow-lg transition-all rounded-xl min-h-[44px]"
              />
            )}
          </div>
        </div>
      </section>

      {/* MAPA REFERENCIAL */}
      {event.seatingMapImage && (
        <section id="mapa" className="py-16 sm:py-20 bg-white border-b border-gray-200">
          <div className="max-w-4xl mx-auto px-5 sm:px-6 text-center">
            <div className="flex items-center justify-center gap-3 mb-4">
              <span className="w-8 h-[2px] bg-[#C5A059]" />
              <span className="text-xs font-bold text-[#C5A059] uppercase tracking-[0.2em]">
                Referencia Visual
              </span>
              <span className="w-8 h-[2px] bg-[#C5A059]" />
            </div>
            <div className="relative w-full max-w-lg mx-auto rounded-2xl overflow-hidden shadow-xl border-4 border-white bg-gray-50 aspect-[4/3]">
              <Image
                src={event.seatingMapImage}
                alt="Mapa Referencial"
                fill
                sizes="(max-width: 768px) 100vw, 512px"
                className="object-contain p-2"
              />
            </div>
            <p className="text-xs sm:text-sm text-gray-500 mt-4 max-w-md mx-auto italic">
              Esta es una vista referencial del espacio. Las ubicaciones específicas serán asignadas en la puerta.
            </p>
          </div>
        </section>
      )}

      {/* INFORMACIÓN */}
      <section id="informacion" className="py-16 sm:py-24 bg-[#F4F6F8]">
        <div className="max-w-6xl mx-auto px-5 sm:px-8">
          <div className="mb-8 text-left">
            <div className="flex items-center justify-start gap-3 mb-2">
              <span className="w-8 h-[2px] bg-[#C5A059]" />
              <span className="text-xs font-bold text-[#0F4C81] uppercase tracking-[0.3em]">
                La Experiencia
              </span>
            </div>
            <h2 className="text-3xl sm:text-4xl md:text-5xl font-display font-black text-[#0F4C81] uppercase tracking-tight mb-2">
              Acerca del Evento
            </h2>
            <p className="text-gray-500 text-sm sm:text-base leading-relaxed max-w-2xl">
              Detalles, gastronomía y artistas frente al Lago Titicaca.
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
            <div className="lg:col-span-7 flex flex-col">
              <div className="relative pl-5 sm:pl-8 border-l-2 border-[#C5A059]/40">
                <p className="text-[#0A1F2E] leading-relaxed sm:leading-loose text-base sm:text-lg font-normal">
                  <span className="text-5xl sm:text-6xl font-display font-black text-[#C5A059] float-left mr-3 mt-1 leading-[0.8]">
                    {event.description ? event.description.charAt(0) : "P"}
                  </span>
                  {event.description
                    ? event.description.slice(1)
                    : "róximamente más detalles sobre esta experiencia exclusiva."}
                </p>
              </div>

              {event.isRecurring && (
                <div className="mt-6 flex flex-wrap items-center gap-3 rounded-xl border border-[#0F4C81]/15 bg-white p-4">
                  <div className="bg-[#0F4C81] p-2 rounded-full">
                    <Calendar className="w-4 h-4 text-[#C5A059]" />
                  </div>
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-gray-500">
                      Fechas del evento
                    </p>
                    <p className="text-sm sm:text-base font-display font-black uppercase tracking-wide text-[#0F4C81]">
                      {recurringRangeLabel}
                      {event.startTime && event.endTime
                        ? ` · ${event.startTime} - ${event.endTime}`
                        : ""}
                    </p>
                    {event.recurringDays && (
                      <p className="text-xs font-bold uppercase tracking-wider text-[#A9822F]">
                        {event.recurringDays}
                      </p>
                    )}
                  </div>
                </div>
              )}

              {event.artists && (
                <div className="flex items-center gap-4 sm:gap-6 border-t border-gray-300 pt-6 mt-8">
                  <div className="bg-[#0F4C81] p-3 rounded-full shrink-0 shadow-lg">
                    <Music className="w-5 h-5 sm:w-6 sm:h-6 text-[#C5A059]" />
                  </div>
                  <div>
                    <h3 className="text-[10px] font-bold text-gray-500 mb-0.5 uppercase tracking-[0.2em]">
                      Line-up Musical
                    </h3>
                    <p className="text-lg sm:text-2xl font-display font-black text-[#0F4C81] uppercase tracking-wide">
                      {event.artists}
                    </p>
                  </div>
                </div>
              )}
            </div>

            <div className="lg:col-span-5 relative flex justify-center">
              <div className="relative w-full max-w-[340px] bg-white p-3 pb-12 shadow-2xl border border-gray-100 rounded-2xl">
                <div className="relative w-full aspect-[4/5] overflow-hidden bg-gray-200 rounded-xl">
                  <Image
                    src={event.posterImage || heroImage}
                    alt="Póster del Evento"
                    fill
                    sizes="(max-width: 768px) 100vw, 340px"
                    className="object-cover"
                  />
                </div>
                <div className="absolute top-5 -right-2 bg-[#C5A059] text-[#0F4C81] text-[10px] font-black uppercase tracking-widest px-4 py-1.5 shadow-lg rounded-sm">
                  GHL Premium
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* TÉRMINOS */}
      <section id="terminos" className="py-16 sm:py-24 bg-white text-[#0A1F2E]">
        <div className="max-w-6xl mx-auto px-5 sm:px-6">
          <div className="flex flex-col md:flex-row md:items-end justify-between mb-12 gap-4 border-b border-gray-200 pb-6">
            <div>
              <p className="text-xs font-bold text-[#0F4C81] uppercase tracking-[0.3em] mb-2">
                Antes de tu visita
              </p>
              <h2 className="text-3xl sm:text-4xl md:text-5xl font-display font-black text-[#0F4C81] uppercase tracking-tight">
                Lo que debes saber
              </h2>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
            <div className="relative pl-5 border-l-2 border-[#C5A059]">
              <h3 className="text-lg font-display font-black text-[#0F4C81] uppercase tracking-wider mb-2 flex items-center gap-2">
                <Info className="w-4 h-4 text-[#C5A059]" /> Reglas de la Casa
              </h3>
              <p className="text-xs sm:text-sm text-gray-600 leading-relaxed">
                {event.rulesText ||
                  "Máximo 6 entradas por persona. Los menores de edad deben ingresar acompañados de un adulto responsable. No se permiten reingresos una vez abandonado el recinto."}
              </p>
            </div>

            <div className="relative pl-5 border-l-2 border-gray-200">
              <h3 className="text-lg font-display font-black text-[#0F4C81] uppercase tracking-wider mb-2 flex items-center gap-2">
                <CreditCard className="w-4 h-4 text-[#C5A059]" /> Métodos de Pago
              </h3>
              <p className="text-xs sm:text-sm text-gray-600 leading-relaxed">
                {event.allowPayAtEvent
                  ? "Puedes reservar ahora sin pagar online. Cancela el 100% del monto al ingresar al evento."
                  : isReservationMode
                  ? "No se requiere pago online. El pago se realizará directamente en el local al momento de tu visita."
                  : event.paymentInfo ||
                    "Aceptamos Yape, Plin y Transferencias bancarias. Una vez realizado el pago, envía tu comprobante por WhatsApp para validar tu orden y recibir tus QRs."}
              </p>
            </div>

            <div className="relative pl-5 border-l-2 border-gray-200">
              <h3 className="text-lg font-display font-black text-[#0F4C81] uppercase tracking-wider mb-2 flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-[#C5A059]" /> Garantía GHL
              </h3>
              <p className="text-xs sm:text-sm text-gray-500 italic leading-relaxed">
                &ldquo;Cada detalle está cuidadosamente diseñado para que tu única preocupación sea disfrutar de una velada inigualable.&rdquo;
              </p>
            </div>
          </div>
        </div>
      </section>

      <PublicFooter />

      {/* BARRA MÓVIL FLOTANTE — aparece con el scroll y releva al CTA del Hero */}
      <MobileCheckoutBar>
        <div className="flex items-center justify-between gap-3 max-w-md mx-auto">
          <div className="shrink-0">
            <p className="text-[10px] font-bold text-gray-500 uppercase tracking-widest leading-none mb-1">
              {isReservationMode ? "Reserva" : "Desde"}
            </p>
            <p className="text-xl font-display font-black text-[#0F4C81] leading-none">
              {isReservationMode ? "Gratis" : formatPrice(minPrice)}
            </p>
          </div>

          {isMaintenance ? (
            <div className="flex-1 bg-amber-500/10 border border-amber-500/30 text-amber-700 py-3.5 px-4 text-xs font-black uppercase tracking-widest rounded-xl flex items-center justify-center gap-2">
              <span className="w-1.5 h-1.5 bg-amber-500 rounded-full animate-pulse" />
              Próximamente
            </div>
          ) : isSoldOut ? (
            <button
              disabled
              className="flex-1 bg-gray-500 text-white py-3 px-4 text-xs font-black uppercase tracking-widest cursor-not-allowed rounded-xl"
            >
              Agotado
            </button>
          ) : (
            <CheckoutModal
              eventId={event.id}
              eventTitle={event.title}
              accessModel={event.accessModel as "TICKETED" | "FREE_ENTRY" | "RESERVATION"}
              allowFullPayment={event.allowFullPayment}
              allowCustomPayment={event.allowCustomPayment}
              minCustomPaymentPercent={event.minCustomPaymentPercent}
              allowSplitPayment={event.allowSplitPayment}
              allowPayAtEvent={event.allowPayAtEvent}
              requireAccountingValidation={event.requireAccountingValidation}
              hasCollaboratorCode={event.hasCollaboratorCode}
              hasPublicDiscountCode={event.hasPublicDiscountCode}
              zones={formattedZones}
              products={modalAddOns}
              whatsappNumber={PUBLIC_WHATSAPP}
              triggerText={checkoutButtonText}
              className="flex-1 bg-[#C5A059] hover:bg-[#D4B36A] active:scale-98 text-[#0A1F2E] py-3.5 px-4 text-xs font-black uppercase tracking-widest shadow-[0_8px_24px_rgba(197,160,89,0.28)] transition-all rounded-xl min-h-[44px] flex items-center justify-center gap-1.5"
            />
          )}
        </div>
      </MobileCheckoutBar>

      <EventAvailabilityWatcher
        slug={event.slug}
        initialKey={`${event.status}|${isSoldOut}`}
      />
    </main>
  );
}