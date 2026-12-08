// app/eventos/EventsClient.tsx
"use client";

import Link from "next/link";
import Image from "next/image";
import { useEffect, useState, useRef } from "react";
import { MapPin, Clock, ArrowRight, ChevronLeft, ChevronRight, Calendar, LayoutGrid, List } from "lucide-react";
import PublicHeader from "@/components/PublicHeader";
import PublicFooter from "@/components/PublicFooter";
import { PUBLIC_WHATSAPP } from "@/lib/contact";
import { PERU_TIME_ZONE } from "@/lib/dates";

export default function EventsClient({ events }: { events: any[] }) {
  const scrollContainerRef = useRef<HTMLDivElement>(null);

  // Estados para el Evento Estrella Rotativo (Crossfade)
  const [currentHeroIndex, setCurrentHeroIndex] = useState(0);
  
  // Estado para alternar vista (Lista / Cuadrícula)
  const [viewMode, setViewMode] = useState<"grid" | "list">("grid");

  // Función para scroll manual en el carrusel
  const scroll = (direction: "left" | "right") => {
    if (scrollContainerRef.current) {
      const { current } = scrollContainerRef;
      const scrollAmount = direction === "left" ? -350 : 350;
      current.scrollBy({ left: scrollAmount, behavior: "smooth" });
    }
  };

  // 1. Filtramos solo eventos futuros (para que no salgan eventos pasados)
  const futureEvents = events.filter(event => new Date(event.startsAt) >= new Date());

  // 2. Lógica de rotación sutil (Crossfade perfecto)
  useEffect(() => {
    if (futureEvents.length <= 1) return; 
    
    const interval = setInterval(() => {
      setCurrentHeroIndex((prev) => (prev + 1) % Math.min(futureEvents.length, 4));
    }, 6000); // Cambia cada 6 segundos

    return () => clearInterval(interval);
  }, [futureEvents.length]);

  // 3. Selección del evento actual basado en el índice del estado
  //    (el banner destacado rota; el listado de abajo es estático).
  
  // 4. El listado inferior es estático: muestra todos los eventos futuros y
  //    NO cambia cuando el carrusel destacado rota.
  const listEvents = futureEvents;

  // Agrupar los eventos restantes por mes
  const eventsByMonth = listEvents.reduce((acc: Record<string, any[]>, event) => {
    const date = new Date(event.startsAt);
    const monthYear = date.toLocaleDateString("es-PE", { timeZone: PERU_TIME_ZONE, month: "long", year: "numeric" });
    const formattedMonth = monthYear.charAt(0).toUpperCase() + monthYear.slice(1);
    
    if (!acc[formattedMonth]) acc[formattedMonth] = [];
    acc[formattedMonth].push(event);
    return acc;
  }, {});

  return (
      <main className="min-h-screen bg-[#F4F6F8] text-gray-900 overflow-x-hidden font-sans">
        
        {/* HEADER ÚNICO DEL SITIO */}
        <PublicHeader />

        {/* HERO: CARRUSEL DE REFERENCIAS (Identidad Azul Titicaca) */}
      <section className="relative w-full min-h-[100dvh] flex flex-col justify-center pt-32 pb-16 px-6 md:px-16 overflow-hidden bg-[#1A202C]">
        
        {/* Imagen de Fondo (fondo-evento.jpg) */}
        <div className="absolute inset-0 z-0">
          <Image 
            src="/images/eventos/fondo-evento.jpg" 
            alt="Fondo de Eventos GHL"
            fill
            priority
            className="object-cover object-center opacity-50" 
          />
          {/* Degradado sutil para legibilidad */}
          <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/40 to-black/20" />
        </div>

        <div className="relative z-10 max-w-7xl mx-auto w-full flex flex-col lg:flex-row items-center gap-16">
          
          {/* Columna Izquierda: Título Fijo */}
          <div className="w-full lg:w-[35%] shrink-0 text-left">
            <div className="flex items-center gap-3 mb-4">
              {/* Rayita y texto en Dorado */}
              <span className="w-8 h-[2px] bg-[#C5A059]" />
              <span className="text-xs font-bold text-[#C5A059] uppercase tracking-[0.3em]">Nuestra Trayectoria</span>
            </div>
            
            {/* Título: Blanco y Azul Titicaca */}
            <h1 className="text-5xl md:text-6xl lg:text-7xl font-display font-black uppercase tracking-tight leading-[0.95] mb-6 drop-shadow-xl">
              <span className="text-white">Momentos</span><br/>
              <span className="text-[#0F4C81]">Inolvidables</span>
            </h1>
            
            <p className="text-gray-300 text-base leading-relaxed mb-8 max-w-sm drop-shadow-md">
              Un vistazo a las experiencias que hemos creado en el Lago Titicaca. Descubre por qué somos el destino preferido para eventos exclusivos.
            </p>
            
            {/* Botón original: texto blanco, línea inferior dorada */}
            <Link href="/nosotros" className="inline-flex items-center gap-2 text-white font-bold uppercase tracking-widest text-xs border-b border-[#C5A059] pb-1 hover:text-[#C5A059] transition-colors drop-shadow-sm">
              Conoce nuestro trabajo <ArrowRight className="w-4 h-4" />
            </Link>
          </div>

          {/* Columna Derecha: Carrusel */}
          <div className="w-full lg:w-[65%] relative">
            
            {/* Botón Flecha Izquierda */}
            <button 
              onClick={() => scroll("left")}
              className="absolute left-1 md:-left-6 top-1/2 -translate-y-1/2 z-20 bg-black/40 hover:bg-[#0F4C81] text-white p-2.5 md:p-3 rounded-full shadow-xl transition-all border border-white/20 flex items-center justify-center backdrop-blur-md"
            >
              <ChevronLeft className="w-5 h-5 md:w-6 md:h-6" />
            </button>

            {/* Contenedor de Tarjetas (Se oculta la barra de scroll) */}
            <div 
              ref={scrollContainerRef}
              className="flex gap-6 overflow-x-auto snap-x snap-mandatory"
              style={{ scrollbarWidth: 'none', msOverflowStyle: 'none' }}
            >
              {/* ARRAY DE DATOS INTEGRADO AQUÍ MISMO */}
              {[
                { image: "/images/evidencia/1.png", title: "Noche de Gala", description: "Una velada exclusiva con cena maridaje y música en vivo frente al Lago Titicaca." },
                { image: "/images/evidencia/2.png", title: "Sunset Session", description: "Atardecer inolvidable con coctelería de autor y DJ sets en nuestra terraza principal." },
                { image: "/images/evidencia/3.png", title: "Festival Andino", description: "Celebración de la cultura y la mística andina con danzas tradicionales y gastronomía local." },
                { image: "/images/evidencia/4.png", title: "Cata de Vinos", description: "Un recorrido por los mejores valles vitivinícolas del Perú acompañado de quesos artesanales." },
                { image: "/images/evidencia/5.png", title: "Gala Benéfica", description: "Noche de elegancia y solidaridad con subasta silenciosa y presentaciones especiales." },
                { image: "/images/evidencia/6.png", title: "Lanzamiento Privado", description: "Presentación exclusiva para invitados VIP con experiencia inmersiva y cócteles de bienvenida." },
                { image: "/images/evidencia/7.png", title: "Cena de Autor", description: "Menú degustación de 7 tiempos creado por nuestro chef estrella, inspirado en los Andes." },
                { image: "/images/evidencia/8.png", title: "After Party", description: "La celebración continuó hasta el amanecer con mixología premium y vistas panorámicas." },
                { image: "/images/evidencia/9.png", title: "Encuentro Corporativo", description: "Jornada de integración y networking para líderes de la industria turística en Puno." },
                { image: "/images/evidencia/10.png", title: "Experiencia Mística", description: "Conexión con la Pachamama en una ceremonia privada al aire libre bajo las estrellas." }
              ].map((event, idx) => (
                <div 
                  key={idx} 
                  className="snap-center shrink-0 w-[280px] md:w-[320px] h-[500px] rounded-xl overflow-hidden relative group shadow-2xl border border-white/10 cursor-pointer"
                >
                  <Image 
                    src={event.image} 
                    alt={event.title} 
                    fill 
                    sizes="(max-width: 768px) 280px, 320px"
                    preload={idx < 3}
                    className="object-cover group-hover:scale-110 transition-transform duration-700" 
                  />
                  
                  {/* Overlay Oscuro (Solo abajo para el texto) */}
                  <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/10 to-transparent opacity-90 group-hover:opacity-100 transition-opacity duration-300" />
                  
                  {/* Texto */}
                  <div className="absolute bottom-0 left-0 w-full p-6 text-left text-white">
                    <span className="text-[10px] font-bold text-white/70 uppercase tracking-widest mb-2 block">
                      Evento Pasado
                    </span>
                    <h3 className="text-2xl font-display font-black uppercase leading-tight mb-2">
                      {event.title}
                    </h3>
                    
                    {/* Texto extra que aparece en Hover */}
                    <div className="max-h-0 opacity-0 group-hover:max-h-40 group-hover:opacity-100 transition-all duration-500 overflow-hidden">
                      <p className="text-sm text-gray-300 leading-relaxed mb-4 mt-2">
                        {event.description}
                      </p>
                    </div>

                    {/* Botón en Azul Titicaca (con hover a blanco) */}
                    <span className="inline-block bg-[#0F4C81] hover:bg-white hover:text-[#0F4C81] text-white px-4 py-2 text-[10px] font-bold uppercase tracking-widest transition-colors mt-2 rounded-sm border border-transparent">
                      Ver Referencia
                    </span>
                  </div>
                </div>
              ))}
            </div>

            {/* Botón Flecha Derecha */}
            <button 
              onClick={() => scroll("right")}
              className="absolute right-1 md:-right-6 top-1/2 -translate-y-1/2 z-20 bg-black/40 hover:bg-[#0F4C81] text-white p-2.5 md:p-3 rounded-full shadow-xl transition-all border border-white/20 flex items-center justify-center backdrop-blur-md"
            >
              <ChevronRight className="w-5 h-5 md:w-6 md:h-6" />
            </button>

          </div>
        </div>
      </section>

        {/* SECCIÓN BLANCA: SOLO EL BANNER ESTRELLA */}
        <section className="py-24 bg-white">
          <div className="max-w-7xl mx-auto px-6">
            
            {/* Título de la sección de eventos */}
            <div className="flex flex-col md:flex-row md:items-end justify-between mb-12 gap-4">
              <div>
                <div className="flex items-center gap-3 mb-2">
                  <span className="w-8 h-[2px] bg-[#C5A059]" />
                  <span className="text-xs font-bold text-[#0F4C81] uppercase tracking-[0.2em]">Cartelera Destacada</span>
                </div>
                <h2 className="text-4xl md:text-5xl font-display font-black text-[#0F4C81] uppercase tracking-tight leading-[1.1]">
                  Próximos Eventos
                </h2>
              </div>
            </div>

            {events.length === 0 ? (
              <div className="text-center py-20 text-gray-500 border border-dashed border-gray-300 bg-white rounded-2xl">
                Próximamente estaremos anunciando nuevos eventos.
              </div>
            ) : (
              <div className="space-y-16">
                
                {/* 1. EVENTO ESTRELLA ROTATIVO (Crossfade Perfecto) */}
                <div className="relative w-full h-[400px] md:h-[500px] rounded-3xl overflow-hidden shadow-2xl bg-[#0A1F2E]">
                  {futureEvents.slice(0, 4).map((event, index) => {
                    const isActive = index === currentHeroIndex;
                    return (
                      <Link 
                        key={event.id}
                        href={`/eventos/${event.slug}`} 
                        className={`absolute inset-0 group block transition-opacity duration-1000 ease-in-out ${isActive ? 'opacity-100 z-10' : 'opacity-0 z-0 pointer-events-none'}`}
                      >
                        <Image 
                          src={event.bannerImage || event.posterImage || "/images/fondo-hotel.jpg"} 
                          alt={event.title} 
                          fill 
                          sizes="100vw"
                          className="object-cover group-hover:scale-105 transition-transform duration-1000" 
                        />
                        
                        <div className="absolute inset-0 bg-gradient-to-t from-[#0A1F2E] via-[#0A1F2E]/40 to-transparent" />
                        
                        <div className="absolute bottom-0 left-0 p-8 md:p-12 text-white w-full">
                          <div className="inline-block bg-[#C5A059] text-[#0A1F2E] px-3 py-1 text-[10px] font-black uppercase tracking-widest mb-4">
                            El más esperado
                          </div>
                          
                          <h3 className="text-4xl md:text-6xl font-display font-black uppercase leading-[0.95] mb-4 transition-colors duration-500 group-hover:text-[#0F4C81]">
                            {event.title}
                          </h3>
                          
                          <div className="flex flex-wrap items-center gap-6 text-sm font-bold uppercase tracking-widest text-gray-300">
                            <p className="flex items-center gap-2">
                              <Calendar className="w-5 h-5 text-[#C5A059]" /> 
                              {new Date(event.startsAt).toLocaleDateString("es-PE", { timeZone: PERU_TIME_ZONE, day: '2-digit', month: 'long' }).toUpperCase()}
                            </p>
                            <p className="flex items-center gap-2">
                              <MapPin className="w-5 h-5 text-[#C5A059]" /> GHL Lago Titicaca
                            </p>
                          </div>
                        </div>
                      </Link>
                    );
                  })}
                </div>

              </div>
            )}
          </div>
        </section>

        {/* SECCIÓN GRIS: FONDO DE LADO A LADO PARA LA LISTA DE EVENTOS */}
        <section className="w-full bg-[#F4F6F8] py-20 border-t border-gray-200">
          <div className="max-w-7xl mx-auto px-6">
            
            {/* 2. LISTA / GRILLA DE OTROS EVENTOS */}
            <div className="w-full">
              
              {/* Cabecera de la sección (Título y Toggle) */}
              <div className="flex flex-col md:flex-row md:items-end justify-between mb-8 gap-4 pb-6">
                <div>
                  <div className="flex items-center gap-3 mb-2">
                    <span className="w-8 h-[2px] bg-[#C5A059]" />
                    <span className="text-xs font-bold text-[#0F4C81] uppercase tracking-[0.2em]">Explora el calendario</span>
                  </div>
                  <h3 className="text-4xl md:text-5xl font-display font-black text-[#0F4C81] uppercase tracking-tight leading-[1.1]">
                    Todos los Eventos
                  </h3>
                </div>
                
                {/* Aquí va el bloque de los botones de Lista / Cuadrícula que ya tenías */}
                <div className="flex bg-white rounded-full p-1 w-fit border border-gray-200 shadow-sm">
                  <button
                    type="button"
                    onClick={() => setViewMode("grid")}
                    aria-label="Vista de cuadrícula"
                    aria-pressed={viewMode === "grid"}
                    className={`flex h-9 w-9 items-center justify-center rounded-full transition-colors ${
                      viewMode === "grid"
                        ? "bg-[#0F4C81] text-white"
                        : "text-gray-500 hover:text-[#0F4C81]"
                    }`}
                  >
                    <LayoutGrid className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode("list")}
                    aria-label="Vista de lista"
                    aria-pressed={viewMode === "list"}
                    className={`flex h-9 w-9 items-center justify-center rounded-full transition-colors ${
                      viewMode === "list"
                        ? "bg-[#0F4C81] text-white"
                        : "text-gray-500 hover:text-[#0F4C81]"
                    }`}
                  >
                    <List className="h-4 w-4" />
                  </button>
                </div>
              </div>

              {Object.entries(eventsByMonth).map(([month, monthEvents]) => (
                <div key={month} className="mb-12 last:mb-0">
                  
                  {/* Título del Mes */}
                  <h4 className="text-xl font-bold text-[#0F4C81] uppercase tracking-wider mb-5">
                    {month}
                  </h4>

                  {/* VISTA DE LISTA EDITORIAL */}
                  {viewMode === "list" ? (
                    <div className="flex flex-col gap-4">
                      {monthEvents.map((event) => {
                        const eventDate = new Date(event.startsAt);
                        const day = Number(eventDate.toLocaleDateString("es-PE", { timeZone: PERU_TIME_ZONE, day: "numeric" }));
                        const monthShort = eventDate.toLocaleDateString("es-PE", { timeZone: PERU_TIME_ZONE, month: 'short' }).toUpperCase().replace('.', '');
                        const minPrice = event.zones && event.zones.length > 0 ? Number(event.zones[0].price) : 180.00;

                        return (
                          <Link 
                            key={event.id} 
                            href={`/eventos/${event.slug}`} 
                            className="group relative flex flex-col md:flex-row items-center bg-white hover:bg-white/80 border border-gray-100 rounded-2xl overflow-hidden shadow-sm hover:shadow-xl transition-all duration-300"
                          >
                            {/* 1. Fecha (Izquierda) - CON LA LÍNEA QUE NACE DEL CENTRO */}
                            <div className="relative flex flex-col items-center justify-center w-full md:w-28 py-4 md:py-6 border-b md:border-b-0 border-gray-100 transition-colors duration-300">
                              
                              {/* LA LÍNEA MÁGICA */}
                              <div className="absolute right-0 top-1/2 -translate-y-1/2 w-[3px] h-full bg-[#0F4C81] origin-center scale-y-0 group-hover:scale-y-100 transition-transform duration-500 ease-out z-10 pointer-events-none" />

                              <span className="text-[10px] font-bold text-gray-500 uppercase tracking-widest">{monthShort}</span>
                              <span className="text-4xl font-display font-black text-[#0F4C81] leading-none mt-1">{day}</span>
                            </div>

                            {/* 2. Imagen y Textos (Centro) */}
                            <div className="flex flex-1 items-center gap-6 p-4 md:p-6 w-full">
                              <div className="relative w-32 md:w-40 aspect-[4/3] rounded-lg overflow-hidden shrink-0 hidden sm:block shadow-md">
                                <Image 
                                  src={event.posterImage || event.coverImage || "/images/fondo-hotel.jpg"} 
                                  alt={event.title} 
                                  fill 
                                  className="object-cover group-hover:scale-110 transition-transform duration-500" 
                                />
                              </div>
                              <div className="flex flex-col gap-2">
                                <h5 className="text-xl md:text-2xl font-display font-black text-[#0A1F2E] uppercase group-hover:text-[#0F4C81] transition-colors leading-tight line-clamp-2">
                                  {event.title}
                                </h5>
                                <div className="flex flex-wrap items-center gap-4 text-xs text-gray-500 font-bold uppercase tracking-wider">
                                  <span className="flex items-center gap-1">
                                    <MapPin className="w-3 h-3 text-[#C5A059]" /> GHL Lago Titicaca
                                  </span>
                                  <span className="flex items-center gap-1">
                                    <Clock className="w-3 h-3 text-[#C5A059]" /> {new Date(event.startsAt).toLocaleTimeString("es-PE", { timeZone: PERU_TIME_ZONE, hour: "2-digit", minute: "2-digit" })} Hrs
                                  </span>
                                </div>
                              </div>
                            </div>

                            {/* 3. Precio y Botón (Derecha) */}
                            <div className="px-6 py-4 md:py-6 w-full md:w-auto border-t md:border-t-0 md:border-l border-gray-100 flex flex-row md:flex-col items-center md:items-end justify-between md:justify-center gap-2 md:gap-1 transition-colors duration-300">
                              <div className="text-right">
                                <span className="text-[10px] text-gray-400 font-bold uppercase block">Desde</span>
                                <span className="text-2xl font-display font-black text-[#0F4C81]">S/ {minPrice.toFixed(2)}</span>
                              </div>
                              <span className="inline-flex items-center gap-1 text-[#C5A059] hover:text-[#0F4C81] text-xs font-bold uppercase tracking-widest transition-colors mt-0 md:mt-2">
                                Comprar <ArrowRight className="w-3 h-3" />
                              </span>
                            </div>
                          </Link>
                        );
                      })}
                    </div>
                  ) : (
                    
                    /* VISTA DE CUADRÍCULA */
                    <div className="grid grid-cols-2 gap-3 md:gap-6 md:grid-cols-2 lg:grid-cols-3">
                      {monthEvents.map((event) => {
                        const minPrice = event.zones && event.zones.length > 0 ? Number(event.zones[0].price) : 180.00;
                        const eventDate = new Date(event.startsAt);
                        const day = Number(eventDate.toLocaleDateString("es-PE", { timeZone: PERU_TIME_ZONE, day: "numeric" }));
                        const monthShort = eventDate.toLocaleDateString("es-PE", { timeZone: PERU_TIME_ZONE, month: 'short' }).toUpperCase().replace('.', '');
                        
                        return (
                          <Link 
                            key={event.id} 
                            href={`/eventos/${event.slug}`} 
                            className="group flex flex-col bg-white rounded-xl md:rounded-2xl overflow-hidden shadow-sm hover:shadow-2xl hover:-translate-y-2 transition-all duration-300 border border-gray-100"
                          >
                            <div className="relative w-full aspect-square md:aspect-[4/5] overflow-hidden bg-gray-100">
                              <Image 
                                src={event.posterImage || event.coverImage || "/images/fondo-hotel.jpg"} 
                                alt={event.title}     
                                fill
                                sizes="(max-width: 768px) 50vw, 33vw"
                                className="object-cover group-hover:scale-110 transition-transform duration-700"
                              />
                              <div className="absolute top-2 left-2 md:top-4 md:left-4 bg-white/95 backdrop-blur-sm rounded-md md:rounded-lg px-2 py-1 md:px-3 md:py-2 shadow-lg flex flex-col items-center">
                                <span className="text-[8px] md:text-[10px] font-bold text-gray-500 uppercase tracking-widest">{monthShort}</span>
                                <span className="text-lg md:text-2xl font-display font-black text-[#0A1F2E] leading-none">{day}</span>
                              </div>
                            </div>

                            <div className="p-3 md:p-6 flex flex-col flex-1">
                              <h4 className="text-sm md:text-xl font-display font-black text-[#0A1F2E] mb-2 md:mb-3 group-hover:text-[#0F4C81] transition-colors leading-tight uppercase line-clamp-2">
                                {event.title}
                              </h4>
                              
                              <div className="mt-auto pt-2 md:pt-4 border-t border-gray-100 flex items-center justify-between gap-1">
                                <div>
                                  <p className="text-[8px] md:text-[9px] text-gray-400 uppercase tracking-widest mb-0.5 md:mb-1 font-bold">Desde</p>
                                  <p className="text-base md:text-2xl font-display font-black text-[#0F4C81]">S/ {minPrice.toFixed(2)}</p>
                                </div>
                                <span className="inline-flex items-center justify-center w-7 h-7 md:w-10 md:h-10 shrink-0 rounded-full bg-[#F4F6F8] group-hover:bg-[#0F4C81] text-gray-400 group-hover:text-white transition-colors duration-300">
                                  <ArrowRight className="w-4 h-4 md:w-5 md:h-5" />
                                </span>
                              </div>
                            </div>
                          </Link>
                        );
                      })}
                    </div>
                  )}
                </div>
              ))}
            </div>

          </div>
        </section>

        <PublicFooter />

      </main>
    );
  }