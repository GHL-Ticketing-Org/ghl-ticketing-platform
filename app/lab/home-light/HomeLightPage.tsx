"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Ticket, MapPin, ChevronRight, Globe, ChevronLeft, Star, Camera, Music, Share2 } from "lucide-react";

// --- COMPONENTE CONTADOR MINIMALISTA ---
function CountdownTimer({ targetDate, onComplete }: { targetDate: Date, onComplete: () => void }) {
  const [timeLeft, setTimeLeft] = useState({ days: 0, hours: 0, minutes: 0, seconds: 0 });

  useEffect(() => {
    const interval = setInterval(() => {
      const now = new Date().getTime();
      const distance = targetDate.getTime() - now;

      if (distance < 5000) {
        clearInterval(interval);
        onComplete();
        return;
      }

      setTimeLeft({
        days: Math.floor(distance / (1000 * 60 * 60 * 24)),
        hours: Math.floor((distance % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60)),
        minutes: Math.floor((distance % (1000 * 60 * 60)) / (1000 * 60)),
        seconds: Math.floor((distance % (1000 * 60)) / 1000),
      });
    }, 1000);

    return () => clearInterval(interval);
  }, [targetDate, onComplete]);

  // DISEÑO MINIMALISTA (Sin cajas ni fondos negros)
  return (
    <div className="flex items-center gap-6 md:gap-10">
      {[
        { label: "Días", value: timeLeft.days }, 
        { label: "Horas", value: timeLeft.hours }, 
        { label: "Min", value: timeLeft.minutes }, 
        { label: "Seg", value: timeLeft.seconds }
      ].map((item, idx) => (
        <div key={item.label} className="flex items-center gap-6 md:gap-10">
          {idx > 0 && <span className="w-[1px] h-8 md:h-10 bg-white/20" />}
          <div className="flex flex-col items-center">
            <span className="text-4xl md:text-6xl font-display font-light text-white tabular-nums tracking-tighter drop-shadow-lg">
              {String(item.value).padStart(2, '0')}
            </span>
            <span className="text-[9px] font-bold text-white/50 uppercase tracking-[0.2em] mt-2">
              {item.label}
            </span>
          </div>
        </div>
      ))}
    </div>
  );
}

// --- CARRUSEL DE VIDEOS (Momentos GHL) ---
const videos = [
  "/videos/evento-1.mp4", 
  "/videos/evento-2.mp4", 
  "/videos/evento-3.mp4", 
  "/videos/evento-4.mp4", 
  "/videos/evento-5.mp4", 
  "/videos/evento-6.mp4"
];

function VideoMarquee() {
  return (
    <div className="relative w-full overflow-hidden py-10 bg-[#F4F6F8]">
      {/* Máscara suave a los lados */}
      <div 
        className="absolute inset-0 z-10 pointer-events-none" 
        style={{ 
          maskImage: 'linear-gradient(to right, transparent, black 15%, black 85%, transparent)', 
          WebkitMaskImage: 'linear-gradient(to right, transparent, black 15%, black 85%, transparent)' 
        }} 
      />
      
      {/* Contenedor de la animación */}
      <div className="flex w-max animate-scroll-marquee transform-gpu will-change-transform">
        {/* Renderizamos 3 grupos idénticos para un bucle perfecto y sin parpadeos */}
        {[1, 2, 3].map((group) => (
          <div key={group} className="flex gap-6 px-3">
            {videos.map((videoSrc, idx) => (
              <div 
                key={`g${group}-${idx}`} 
                className="relative w-[280px] md:w-[320px] aspect-[9/16] overflow-hidden shrink-0 bg-gray-200 rounded-xl shadow-2xl group cursor-pointer"
              >
                {/* Video sin bordes ni barras */}
                <video 
                  src={videoSrc} 
                  autoPlay 
                  muted 
                  loop 
                  playsInline 
                  preload="metadata"
                  poster="/images/fondo-hotel.jpg" 
                  className="object-cover w-full h-full transition-transform duration-700 group-hover:scale-105" 
                />
                
                {/* Overlay sutil para que resalten los videos claros */}
                <div className="absolute inset-0 bg-gradient-to-t from-black/40 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-500" />
                
                {/* Icono decorativo sutil (opcional) */}
                <div className="absolute bottom-4 left-4 opacity-0 group-hover:opacity-100 transition-opacity duration-500">
                  <div className="w-8 h-8 rounded-full bg-white/20 backdrop-blur-md flex items-center justify-center">
                    <svg className="w-4 h-4 text-white" fill="currentColor" viewBox="0 0 24 24"><path d="M8 5v14l11-7z"/></svg>
                  </div>
                </div>
              </div>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

// --- COMPONENTE PRINCIPAL ---
export default function HomeLightPage({ events }: { events: any[] }) {
  const [scrolled, setScrolled] = useState(false);
  const [currentIndex, setCurrentIndex] = useState(0);
  
  const sortedEvents = [...events].sort((a, b) => new Date(a.startsAt).getTime() - new Date(b.startsAt).getTime());
  const [activeEvent, setActiveEvent] = useState(sortedEvents[0]);

  useEffect(() => {
    const handleScroll = () => setScrolled(window.scrollY > 50);
    window.addEventListener("scroll", handleScroll);
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  if (!activeEvent) return <div className="p-10 text-center text-gray-500">No hay eventos disponibles.</div>;

  const nextSlide = () => setCurrentIndex((prev) => (prev + 1) % sortedEvents.length);
  const prevSlide = () => setCurrentIndex((prev) => (prev - 1 + sortedEvents.length) % sortedEvents.length);

  const handleCountdownComplete = () => {
    const currentIndexInSorted = sortedEvents.findIndex(e => e.id === activeEvent.id);
    const nextEvent = sortedEvents[(currentIndexInSorted + 1) % sortedEvents.length];
    setActiveEvent(nextEvent);
  };

  const testImages = ["/images/poster1.webp", "/images/poster2.png", "/images/poster3.png", "/images/poster4.png"];

  return (
    <main className="min-h-screen bg-[#F4F6F8] text-gray-900 overflow-x-hidden font-sans">
      
      {/* OPCIÓN 1 MEJORADA: HEADER FLOTANTE EN CÁPSULA */}
      <header className="fixed top-6 left-1/2 -translate-x-1/2 w-[95%] max-w-7xl z-50">
        <div className={`flex items-center justify-between px-6 py-3 rounded-full transition-all duration-500 border ${
          scrolled 
            ? "bg-white/95 backdrop-blur-xl shadow-2xl border-gray-200" 
            : "bg-black/50 backdrop-blur-xl border-white/10 shadow-lg"
        }`}>
          
          {/* 1. LOGO (Más grande y con hover) */}
          <Link href="/" className="flex items-baseline gap-2 group">
            <span className={`text-4xl font-display tracking-widest transition-colors group-hover:text-[#C5A059] ${scrolled ? "text-gray-900" : "text-white"}`}>
              GHL
            </span>
            <span className="text-xs font-bold text-[#C5A059] tracking-[0.2em] uppercase">
              Titicaca
            </span>
          </Link>

          {/* 2. NAVEGACIÓN (Centrada con separadores) */}
          <nav className="hidden md:flex items-center gap-8 text-xs font-bold uppercase tracking-widest">
            <Link href="/eventos" className={`transition-colors ${scrolled ? "text-gray-600 hover:text-[#0F4C81]" : "text-gray-300 hover:text-white"}`}>Eventos</Link>
            <div className={`h-3 w-[1px] ${scrolled ? "bg-gray-300" : "bg-white/20"}`}></div>
            <Link href="/nosotros" className={`transition-colors ${scrolled ? "text-gray-600 hover:text-[#0F4C81]" : "text-gray-300 hover:text-white"}`}>Nosotros</Link>
            <div className={`h-3 w-[1px] ${scrolled ? "bg-gray-300" : "bg-white/20"}`}></div>
            <Link href="/contacto" className={`transition-colors ${scrolled ? "text-gray-600 hover:text-[#0F4C81]" : "text-gray-300 hover:text-white"}`}>Contacto</Link>
          </nav>

          {/* 3. ACCIONES (Buscador + Perfil + Botón) */}
          <div className="flex items-center gap-4">
            
            {/* Buscador (Solo icono) */}
            <button className={`p-2 rounded-full transition-colors ${scrolled ? "hover:bg-gray-100 text-gray-600" : "hover:bg-white/10 text-gray-300"}`}>
              <Globe className="w-5 h-5" />
            </button>

            {/* Separador vertical */}
            <div className={`h-6 w-[1px] ${scrolled ? "bg-gray-300" : "bg-white/20"}`}></div>

            {/* Botón de Acceso con icono y hover llamativo */}
            <Link 
              href="/login" 
              className={`flex items-center gap-2 px-5 py-2.5 rounded-full text-xs font-bold uppercase tracking-widest transition-all ${
                scrolled 
                  ? "bg-[#0F4C81] text-white hover:bg-blue-900 shadow-md" 
                  : "bg-white text-black hover:bg-[#C5A059] hover:text-white shadow-lg"
              }`}
            >
              <Star className="w-4 h-4" /> Acceso
            </Link>
          </div>
        </div>
      </header>

            {/* 2. CARRUSEL PRINCIPAL (RESPONSIVO E INTELIGENTE) */}
      <section className="relative w-full h-[100dvh] min-h-[600px] overflow-hidden bg-[#0A1F2E]">
        {testImages.map((img, idx) => (
          <div 
            key={idx} 
            className={`absolute inset-0 transition-opacity duration-1000 ease-in-out ${idx === currentIndex ? "opacity-100 z-10" : "opacity-0 z-0"}`}
          >
            {/* La imagen llena el espacio. En celular centra, en desktop ancla arriba para no cortar caras */}
            <img 
              src={img} 
              alt="Concierto" 
              className="w-full h-full object-cover object-center md:object-top" 
            />
            
            {/* Degradado para que el texto SIEMPRE resalte sobre la imagen */}
            <div className="absolute inset-0 bg-gradient-to-t from-black/95 via-black/40 to-transparent" />
            
            {/* Texto con margen responsivo */}
            <div className="absolute bottom-0 left-0 w-full pb-16 px-6 md:px-24 z-20">
              <h2 className="text-4xl md:text-6xl lg:text-7xl font-display font-black uppercase text-white leading-none drop-shadow-2xl">
                {sortedEvents[idx]?.title || "Evento de Prueba"}
              </h2>
              <p className="text-sm md:text-base font-bold mt-4 flex items-center gap-2 text-[#C5A059] uppercase tracking-widest">
                <MapPin className="w-4 h-4 md:w-5 md:h-5" /> GHL Lago Titicaca
              </p>
              <Link href={`/eventos/${sortedEvents[idx]?.slug || '#'}`} className="mt-6 inline-flex items-center gap-2 bg-[#0F4C81] hover:bg-blue-900 text-white px-6 py-3 md:px-8 md:py-4 text-sm md:text-base font-bold uppercase tracking-widest transition-all shadow-lg">
                Comprar Entradas <Ticket className="w-4 h-4 md:w-5 md:h-5" />
              </Link>
            </div>
          </div>
        ))}
        
        {/* Botones de Navegación (Sólidos, Blancos, Azules) */}
        <button onClick={prevSlide} className="absolute left-4 md:left-6 top-1/2 -translate-y-1/2 z-30 bg-white/80 hover:bg-white p-3 md:p-4 rounded-full text-[#0F4C81] shadow-xl transition-all backdrop-blur-sm">
          <ChevronLeft className="w-6 h-6 md:w-8 md:h-8" />
        </button>
        <button onClick={nextSlide} className="absolute right-4 md:right-6 top-1/2 -translate-y-1/2 z-30 bg-white/80 hover:bg-white p-3 md:p-4 rounded-full text-[#0F4C81] shadow-xl transition-all backdrop-blur-sm">
          <ChevronRight className="w-6 h-6 md:w-8 md:h-8" />
        </button>

        {/* Puntos de paginación */}
        <div className="absolute bottom-8 left-1/2 -translate-x-1/2 z-30 flex gap-2">
          {testImages.map((_, idx) => (
            <button key={idx} onClick={() => setCurrentIndex(idx)} className={`w-3 h-3 rounded-full transition-all ${idx === currentIndex ? "bg-white w-8" : "bg-white/40"}`} />
          ))}
        </div>
      </section>

      {/* 3. PRIMERA LISTA (CONCIERTOS ANUNCIADOS - 1 GRANDE + 3 COLUMNA) */}
      <section className="py-24 bg-[#F4F6F8]">
        <div className="max-w-7xl mx-auto px-6">
          
          {/* TÍTULO MEJORADO CON LÍNEA Y SUBTÍTULO */}
          <div className="mb-10 flex flex-col md:flex-row md:items-end justify-between pb-6">
            <div>
              <div className="flex items-center gap-3 mb-2">
                <span className="w-8 h-[2px] bg-[#0F4C81]" />
                <span className="text-xs font-bold text-[#0F4C81] uppercase tracking-[0.2em]">No te lo pierdas</span>
              </div>
              <h2 className="text-4xl md:text-5xl font-display font-black text-gray-900 uppercase tracking-tight">Eventos Anunciados</h2>
            </div>
            <Link href="/eventos" className="mt-4 md:mt-0 text-xs font-bold text-gray-500 hover:text-[#0F4C81] uppercase tracking-widest flex items-center gap-2 transition-colors">
              Ver todos los eventos <ChevronRight className="w-4 h-4" />
            </Link>
          </div>
          
          {/* Contenedor con altura fija */}
          <div className="flex flex-col lg:flex-row gap-6 h-[600px]">
            
            {/* Evento Principal (Izquierda) */}
            <div className="lg:w-2/3 h-full">
              <Link href={`/eventos/${sortedEvents[0]?.slug || '#'}`} className="group block relative h-full overflow-hidden shadow-2xl">
                <img src={testImages[0]} alt="Evento Principal" className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-700" />
                {/* Degradado para resaltar el texto */}
                <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/30 to-transparent" />
                <div className="absolute bottom-12 left-12 text-white">
                  <div className="inline-block bg-[#C5A059] text-black px-3 py-1 text-[10px] font-black uppercase tracking-widest mb-4">
                    Evento Destacado
                  </div>
                  <h3 className="text-5xl md:text-6xl font-display font-black uppercase leading-[0.95] drop-shadow-lg">
                    {sortedEvents[0]?.title || "Gala Andina"}
                  </h3>
                  <p className="text-base font-bold mt-4 flex items-center gap-2 text-white/90">
                    <MapPin className="w-5 h-5 text-[#C5A059]" /> GHL Lago Titicaca
                  </p>
                  <span className="mt-8 inline-flex items-center gap-2 bg-[#0F4C81] text-white px-8 py-4 text-xs font-bold uppercase tracking-widest group-hover:bg-blue-900 transition-colors shadow-lg">
                    Comprar Entradas <ChevronRight className="w-4 h-4" />
                  </span>
                </div>
              </Link>
            </div>

            {/* Columna Derecha (3 eventos) */}
            <div className="lg:w-1/3 flex flex-col gap-4 h-full">
              {testImages.slice(1, 4).map((img, index) => (
                <Link 
                  key={index} 
                  href={`/eventos/${sortedEvents[index+1]?.slug || '#'}`} 
                  className="group flex-1 flex gap-4 bg-white border border-gray-200 border-l-4 border-l-[#C5A059] hover:border-l-[#0F4C81] hover:shadow-xl transition-all duration-300 p-4 relative overflow-hidden"
                >
                  {/* Imagen del Evento (Pequeña) */}
                  <div className="w-24 h-full overflow-hidden shrink-0 shadow-sm">
                    <img src={img} alt="Evento" className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-500" />
                  </div>
                  
                  {/* Información del Evento */}
                  <div className="flex flex-col justify-center flex-1">
                    {/* Fecha Pequeña */}
                    <p className="text-[10px] font-black text-[#0F4C81] uppercase tracking-widest mb-1">
                      {new Date(sortedEvents[index+1]?.startsAt || new Date()).toLocaleDateString("es-PE", { timeZone: "America/Lima", day: '2-digit', month: 'short' }).replace('.', '')}
                    </p>
                    {/* Título Grande */}
                    <h4 className="text-xl font-display font-black text-gray-900 group-hover:text-[#0F4C81] leading-tight line-clamp-2 transition-colors">
                      {sortedEvents[index+1]?.title || "Evento de Prueba"}
                    </h4>
                    {/* Ubicación */}
                    <p className="text-xs text-gray-500 mt-2 flex items-center gap-1">
                      <MapPin className="w-3 h-3 text-[#C5A059]" /> {sortedEvents[index+1]?.venueName || "GHL Lago Titicaca"}
                    </p>
                  </div>
                  
                  {/* Flechita que aparece en Hover */}
                  <ChevronRight className="w-5 h-5 text-gray-300 group-hover:text-[#0F4C81] absolute right-4 top-1/2 -translate-y-1/2 transition-colors" />
                </Link>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* 4. SECCIÓN CONTADOR - MINIMALISTA FORMAL (Live Nation Style) */}
      <section className="relative w-full h-[85vh] min-h-[700px] overflow-hidden bg-[#0A1F2E]">
        
        {/* Imagen de Fondo (Poster5.jpg) - Nítida, sin filtros */}
        <img 
          src="/images/poster6.jpg" 
          alt="Próximo Concierto" 
          className="absolute inset-0 w-full h-full object-cover object-[50%_center]" 
          onError={(e) => {
            e.currentTarget.src = "https://images.unsplash.com/photo-1514525253161-7a46d19cd819?q=80&w=1920&auto=format&fit=crop";
          }}
        />

        {/* Overlay sutil: Solo oscurece la izquierda, el resto se ve nítido */}
        <div className="absolute inset-0 bg-gradient-to-r from-[#0A1F2E]/90 via-[#0A1F2E]/40 to-transparent w-full lg:w-3/4" />

        {/* Contenido Alineado a la Izquierda con Margen Generoso */}
        <div className="relative z-10 h-full max-w-7xl mx-auto px-6 md:px-16 flex flex-col justify-center items-start">
          
          {/* Etiqueta Minimalista */}
          <div className="flex items-center gap-4 mb-6">
            <span className="w-8 h-[1px] bg-[#C5A059]" />
            <span className="text-xs font-bold text-[#C5A059] uppercase tracking-[0.3em]">
              Próximo Concierto
            </span>
          </div>

          {/* Título del Evento */}
          <h2 className="text-4xl md:text-6xl lg:text-7xl font-display font-black text-white uppercase leading-[1.05] tracking-tight mb-10 max-w-2xl drop-shadow-2xl">
            {activeEvent.title}
          </h2>

          {/* CONTADOR USANDO EL COMPONENTE ARREGLADO */}
          <div className="mb-12">
            <CountdownTimer 
              key={activeEvent.id} 
              targetDate={new Date(activeEvent.startsAt)} 
              onComplete={handleCountdownComplete} 
            />
          </div>

          {/* Botón Blanco Minimalista (Hover Azul Titicaca) */}
          <Link 
            href={`/eventos/${activeEvent.slug}`} 
            className="group inline-flex items-center gap-3 bg-white text-[#0A1F2E] hover:bg-[#0F4C81] hover:text-white font-bold py-4 px-10 uppercase tracking-[0.15em] text-xs transition-all duration-300 shadow-xl"
          >
            Comprar Tickets 
            <Ticket className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
          </Link>
        </div>
      </section>

      {/* 5. SEGUNDA LISTA (LISTA COMPLETA - DISEÑO TIPO LIVE NATION) */}
      <section className="py-24 bg-[#F4F6F8]"> {/* Ajustado a py-16 para reducir espacio */}
        <div className="max-w-7xl mx-auto px-6">
          
          {/* Título de la sección con el mismo margen y estilo */}
          <div className="mb-10 flex flex-col md:flex-row md:items-end justify-between pb-6">
            <div>
              <div className="flex items-center gap-3 mb-2">
                <span className="w-8 h-[2px] bg-[#0F4C81]" />
                <span className="text-xs font-bold text-[#0F4C81] uppercase tracking-[0.2em]">Explora el calendario</span>
              </div>
              <h2 className="text-4xl md:text-5xl font-display font-black text-gray-900 uppercase tracking-tight">
                Lista Completa de Eventos
              </h2>
            </div>
          </div>

          {/* Contenedor de la lista con gap */}
          <div className="flex flex-col gap-3">
            {sortedEvents.map((event, index) => {
              const eventDate = new Date(event.startsAt);
              const day = Number(eventDate.toLocaleDateString("es-PE", { timeZone: "America/Lima", day: "numeric" }));
              const month = eventDate.toLocaleDateString("es-PE", { timeZone: "America/Lima", month: "short" }).toUpperCase().replace(".", "");
              
              return (
                <Link 
                  key={event.id} 
                  href={`/eventos/${event.slug}`} 
                  className="group flex flex-col md:flex-row items-center gap-6 p-4 md:p-5 bg-white border border-gray-200 hover:border-[#C5A059] shadow-sm hover:shadow-lg transition-all duration-300 relative overflow-hidden"
                >
                  {/* Bloque de Fecha (Fondo gris muy suave en hover) */}
                  <div className="flex flex-col items-center justify-center w-24 shrink-0 text-center md:border-r border-gray-200 md:pr-6 group-hover:border-[#C5A059]/30 transition-colors">
                    <span className="text-4xl md:text-5xl font-display font-black text-[#0F4C81] leading-none">
                      {day}
                    </span>
                    <span className="text-[10px] font-bold text-gray-500 uppercase tracking-widest mt-1">
                      {month}
                    </span>
                  </div>

                  {/* Póster del Evento (Más grande y con sombra) */}
                  <div className="w-24 h-32 md:w-28 md:h-36 overflow-hidden shrink-0 shadow-md relative">
                    <img 
                      src={event.posterImage || testImages[index % 4]} 
                      alt={event.title} 
                      className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-500" 
                    />
                  </div>

                  {/* Información del Evento */}
                  <div className="flex-1 text-center md:text-left">
                    <h3 className="text-2xl md:text-3xl font-display font-black text-gray-900 group-hover:text-[#0F4C81] transition-colors leading-tight uppercase tracking-tight">
                      {event.title}
                    </h3>
                    <p className="text-gray-500 text-sm font-bold mt-2 flex items-center justify-center md:justify-start gap-2 uppercase tracking-wide">
                      <MapPin className="w-4 h-4 text-[#C5A059]" /> {event.venueName}
                    </p>
                  </div>

                  {/* Acción (Botón con hover elegante) */}
                  <div className="shrink-0 mt-4 md:mt-0">
                    <span className="inline-flex items-center gap-2 bg-[#F4F6F8] text-[#0A1F2E] group-hover:bg-[#0F4C81] group-hover:text-white text-xs font-bold uppercase tracking-widest px-6 py-3 transition-all duration-300 border border-gray-300 group-hover:border-[#0F4C81] shadow-sm">
                      Entradas <ChevronRight className="w-4 h-4" />
                    </span>
                  </div>
                </Link>
              );
            })}
          </div>

        </div>
      </section>

      {/* 6. MOMENTOS GHL */}
      <section className="bg-[#F4F6F8] py-4"> {/* Ajustado a py-12 para pegar el título */}
        <div className="max-w-7xl mx-auto px-6 mb-10">
          <div className="flex items-center gap-3 mb-2">
            <span className="w-8 h-[2px] bg-[#0F4C81]" />
            <span className="text-xs font-bold text-[#0F4C81] uppercase tracking-[0.2em]">Momentos GHL</span>
          </div>
          <h3 className="text-4xl md:text-5xl font-display font-black text-gray-900 leading-[1.1] uppercase tracking-tight">
            Vive la experiencia
          </h3>
        </div>
        <VideoMarquee />
      </section>

                {/* 7. FOOTER PREMIUM (AZUL TITICACA OFICIAL) */}
      <footer className="relative bg-[#0F4C81] pt-20 pb-10 text-white overflow-hidden">
        
        <div className="relative z-10 max-w-7xl mx-auto px-6 grid grid-cols-1 md:grid-cols-4 gap-12 mb-16 text-center md:text-left">
          
          {/* Columna 1: Logo y Descripción */}
          <div className="md:col-span-2">
            <Link href="/" className="inline-flex items-baseline gap-2 mb-6 group">
              {/* Logo en Blanco */}
              <span className="text-5xl font-display font-black tracking-widest text-white group-hover:text-[#C5A059] transition-colors duration-300">
                GHL
              </span>
              {/* Titicaca en Dorado */}
              <span className="text-sm font-bold text-[#C5A059] tracking-[0.3em] uppercase">
                Titicaca
              </span>
            </Link>
            <p className="text-blue-100 text-sm leading-relaxed max-w-sm mx-auto md:mx-0">
              Vive experiencias inolvidables en el corazón de los Andes. Un legado de lujo, cultura y mística que redefine el entretenimiento premium en el Lago Titicaca.
            </p>
          </div>

          {/* Columna 2: Enlaces Legales */}
          <div className="flex flex-col gap-4 text-sm text-blue-100">
            <h4 className="text-white font-black uppercase tracking-[0.2em] text-xs mb-2">Legal</h4>
            <Link href="#" className="hover:text-[#C5A059] transition-colors duration-300 w-fit mx-auto md:mx-0 relative group">
              Política de Privacidad
              <span className="absolute -bottom-1 left-0 w-0 h-[1px] bg-[#C5A059] transition-all duration-300 group-hover:w-full" />
            </Link>
            <Link href="#" className="hover:text-[#C5A059] transition-colors duration-300 w-fit mx-auto md:mx-0 relative group">
              Política de Cookies
              <span className="absolute -bottom-1 left-0 w-0 h-[1px] bg-[#C5A059] transition-all duration-300 group-hover:w-full" />
            </Link>
            <Link href="#" className="hover:text-[#C5A059] transition-colors duration-300 w-fit mx-auto md:mx-0 relative group">
              Términos y Condiciones
              <span className="absolute -bottom-1 left-0 w-0 h-[1px] bg-[#C5A059] transition-all duration-300 group-hover:w-full" />
            </Link>
          </div>

          {/* Columna 3: Redes Sociales */}
          <div>
            <h4 className="text-white font-black uppercase tracking-[0.2em] text-xs mb-6">Síguenos</h4>
            <div className="flex justify-center md:justify-start gap-4">
              <a href="#" className="w-12 h-12 rounded-full border border-white/30 flex items-center justify-center text-white hover:text-[#0F4C81] hover:bg-[#C5A059] hover:border-[#C5A059] transition-all duration-300 shadow-md" title="Instagram">
                <Camera className="w-5 h-5" />
              </a>
              <a href="#" className="w-12 h-12 rounded-full border border-white/30 flex items-center justify-center text-white hover:text-[#0F4C81] hover:bg-[#C5A059] hover:border-[#C5A059] transition-all duration-300 shadow-md" title="Facebook">
                <Globe className="w-5 h-5" />
              </a>
              <a href="#" className="w-12 h-12 rounded-full border border-white/30 flex items-center justify-center text-white hover:text-[#0F4C81] hover:bg-[#C5A059] hover:border-[#C5A059] transition-all duration-300 shadow-md" title="YouTube">
                <Share2 className="w-5 h-5" />
              </a>
              <a href="#" className="w-12 h-12 rounded-full border border-white/30 flex items-center justify-center text-white hover:text-[#0F4C81] hover:bg-[#C5A059] hover:border-[#C5A059] transition-all duration-300 shadow-md" title="TikTok">
                <Music className="w-5 h-5" />
              </a>
            </div>
          </div>
        </div>

        {/* Línea divisoria y Copyright */}
        <div className="relative z-10 max-w-7xl mx-auto px-6 pt-8 border-t border-white/20 flex flex-col md:flex-row justify-between items-center gap-4 text-xs text-blue-200 font-medium tracking-wide">
          <p>© 2026 GHL Lago Titicaca. Todos los derechos reservados.</p>
          <div className="flex items-center gap-2">
            <span className="w-1.5 h-1.5 rounded-full bg-[#C5A059]" />
            <p className="uppercase tracking-widest">Diseño Premium</p>
          </div>
        </div>
      </footer>

    </main>
  );
}