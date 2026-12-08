// app/nosotros/page.tsx
"use client";

import Link from "next/link";
import Image from "next/image";
import { useEffect, useState, useRef } from "react";
import { MapPin, Star, Heart, Globe, Utensils, Bed, Users, Compass, ChevronRight, ChevronDown, ChevronLeft, Search, ArrowRight, User } from "lucide-react";
import PublicHeader from "@/components/PublicHeader";
import PublicFooter from "@/components/PublicFooter";
import { PUBLIC_WHATSAPP } from "@/lib/contact";

// Fotografías reales del hotel y del Lago Titicaca (Puno).
const heroImages = [
  "https://images.unsplash.com/photo-1544144554-41d909fadcf3?auto=format&fit=crop&w=1600&q=80",
  "https://images.unsplash.com/photo-1716358885123-83f8c8987591?auto=format&fit=crop&w=1600&q=80",
  "https://images.unsplash.com/photo-1682101835920-b266789beb01?auto=format&fit=crop&w=1600&q=80",
  "https://images.unsplash.com/photo-1536705284215-000a0c2f0406?auto=format&fit=crop&w=1600&q=80",
];

export default function NosotrosPage() {
  const scrollContainerRef = useRef<HTMLDivElement>(null);

  // Función para scroll manual en el carrusel
  const scroll = (direction: "left" | "right") => {
    if (scrollContainerRef.current) {
      const { current } = scrollContainerRef;
      const scrollAmount = direction === "left" ? -350 : 350;
      current.scrollBy({ left: scrollAmount, behavior: "smooth" });
    }
  };

  return (
    <main className="min-h-screen bg-[#F4F6F8] text-gray-900 overflow-x-hidden font-sans">
      
      {/* HEADER ÚNICO DEL SITIO */}
      <PublicHeader />

      {/* HERO: CARRUSEL MANUAL (Ajustado para igualar a Eventos) */}
      <section className="relative w-full min-h-[100dvh] flex flex-col justify-center pt-32 pb-16 px-6 md:px-16 overflow-hidden bg-[#1A202C]">
        
        <div className="absolute inset-0 z-0">
          <Image 
            src={heroImages[0]} 
            alt="GHL Lago Titicaca" 
            fill
            priority
            className="object-cover object-center opacity-50" 
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black/95 via-black/50 to-black/20" />
        </div>

        <div className="relative z-10 max-w-7xl mx-auto w-full flex flex-col lg:flex-row items-center gap-16">
          
          {/* Columna Izquierda: Título Fijo */}
          <div className="w-full lg:w-[38%] shrink-0 text-left">
            <div className="flex items-center gap-3 mb-4">
              <span className="w-8 h-[2px] bg-[#C5A059]" />
              <span className="text-xs font-bold text-[#C5A059] uppercase tracking-[0.3em]">Nuestra Esencia</span>
            </div>
            
            {/* Título ajustado (leading-[0.95] para que respire igual que Momentos Inolvidables) */}
            <h1 className="text-5xl md:text-6xl lg:text-7xl font-display font-black text-white uppercase tracking-tight leading-[0.95] mb-6 drop-shadow-xl">
              El Legado<br/>
              <span className="text-[#0F4C81]">del Titicaca</span>
            </h1>
            
            <p className="text-gray-300 text-base leading-relaxed mb-8 max-w-sm drop-shadow-md">
              Un refugio de lujo en el corazón de los Andes. Descubre la historia, la arquitectura y la mística que hacen del GHL un destino inigualable.
            </p>
            
            <Link href="/eventos" className="inline-flex items-center gap-2 text-white font-bold uppercase tracking-widest text-xs border-b border-[#C5A059] pb-1 hover:text-[#C5A059] transition-colors drop-shadow-sm">
              Ver próximos eventos <ArrowRight className="w-4 h-4" />
            </Link>
          </div>

          {/* Columna Derecha: Carrusel Manual */}
          <div className="w-full lg:w-[62%] relative">
            <button onClick={() => scroll("left")} className="absolute -left-6 top-1/2 -translate-y-1/2 z-20 bg-black/40 hover:bg-[#0F4C81] text-white p-3 rounded-full shadow-xl transition-all border border-white/20 hidden md:flex items-center justify-center backdrop-blur-md">
              <ChevronLeft className="w-6 h-6" />
            </button>

            <div ref={scrollContainerRef} className="flex gap-6 overflow-x-auto snap-x snap-mandatory" style={{ scrollbarWidth: 'none', msOverflowStyle: 'none' }}>
              {heroImages.map((imgSrc, idx) => (
                <div key={idx} className="snap-center shrink-0 w-[280px] md:w-[320px] h-[450px] rounded-xl overflow-hidden relative group shadow-2xl border border-white/10 cursor-pointer">
                  <Image src={imgSrc} alt={`GHL ${idx}`} fill sizes="(max-width: 768px) 100vw, 33vw" className="object-cover group-hover:scale-110 transition-transform duration-700" />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/10 to-transparent opacity-90 group-hover:opacity-100 transition-opacity duration-300" />
                  <div className="absolute bottom-0 left-0 w-full p-6 text-left text-white">
                    <span className="text-[10px] font-bold text-white/70 uppercase tracking-widest mb-2 block">Instalaciones GHL</span>
                    <h3 className="text-2xl font-display font-black uppercase leading-tight mb-2">
                      {idx === 0 ? "Vista al Lago" : idx === 1 ? "Habitaciones" : idx === 2 ? "Muelle Privado" : "Gastronomía"}
                    </h3>
                    <div className="max-h-0 opacity-0 group-hover:max-h-40 group-hover:opacity-100 transition-all duration-500 overflow-hidden">
                      <p className="text-sm text-gray-300 leading-relaxed mb-4 mt-2">Descubre los espacios diseñados para tu confort.</p>
                    </div>
                    <span className="inline-block bg-[#0F4C81] hover:bg-white hover:text-[#0F4C81] text-white px-4 py-2 text-[10px] font-bold uppercase tracking-widest transition-colors mt-2 rounded-sm border border-transparent">
                      Ver Galería
                    </span>
                  </div>
                </div>
              ))}
            </div>

            <button onClick={() => scroll("right")} className="absolute -right-6 top-1/2 -translate-y-1/2 z-20 bg-black/40 hover:bg-[#0F4C81] text-white p-3 rounded-full shadow-xl transition-all border border-white/20 hidden md:flex items-center justify-center backdrop-blur-md">
              <ChevronRight className="w-6 h-6" />
            </button>
          </div>
        </div>
      </section>

      {/* SECCIÓN 1: HISTORIA (Fondo Blanco + Estructura de Título Correcta) */}
      <section className="py-24 bg-white">
        <div className="max-w-7xl mx-auto px-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-16 items-center">
            <div>
              {/* Título Estructurado */}
              <div className="mb-8">
                <div className="flex items-center gap-3 mb-2">
                  <span className="w-8 h-[2px] bg-[#C5A059]" />
                  <span className="text-xs font-bold text-[#0F4C81] uppercase tracking-[0.2em]">Nuestra Historia</span>
                </div>
                <h3 className="text-4xl md:text-5xl font-display font-black text-[#0F4C81] uppercase tracking-tight leading-[1.1]">
                  Un refugio de lujo en el <span className="text-[#C5A059]">altiplano</span>
                </h3>
              </div>
              
              <p className="text-gray-600 text-lg leading-relaxed mb-6 font-medium">
                Ubicado en la histórica Isla Esteves, a más de 3,800 metros sobre el nivel del mar, el GHL Hotel Lago Titicaca ofrece una experiencia inigualable. Nuestro muelle privado, la arquitectura imponente y la calidez de nuestro equipo se unen para crear momentos inolvidables.
              </p>
              <p className="text-gray-600 text-lg leading-relaxed font-medium">
                Desde nuestras habitaciones con vista al lago hasta los salones diseñados para eventos de gala, cada rincón está pensado para que nuestros huéspedes y clientes se sumerjan en la mística de Puno sin perder la comodidad de un servicio de clase mundial.
              </p>
            </div>
            
            {/* Imagen con Hover Interactivo */}
            <div className="relative group cursor-pointer">
              <div className="absolute -inset-3 border border-[#C5A059] opacity-40 z-0 translate-x-3 translate-y-3 group-hover:translate-x-4 group-hover:translate-y-4 transition-transform duration-500" />
              <div className="relative h-[500px] overflow-hidden shadow-2xl z-10">
                <img 
                  src="https://images.unsplash.com/photo-1716358885123-83f8c8987591?auto=format&fit=crop&w=1600&q=80" 
                  alt="Hotel GHL" 
                  className="object-cover w-full h-full group-hover:scale-105 transition-transform duration-700"
                />
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* SECCIÓN 2: PILARES (Fondo Gris + Hover Interactivo) */}
      <section className="py-24 bg-[#F4F6F8]">
        <div className="max-w-7xl mx-auto px-6">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
            
            {/* Tarjeta 1 */}
            <div className="bg-white p-8 border border-gray-100 shadow-sm hover:shadow-2xl hover:-translate-y-2 hover:border-[#C5A059] transition-all duration-300 group cursor-default">
              <div className="w-14 h-14 bg-[#0F4C81]/5 rounded-xl flex items-center justify-center mb-6 group-hover:bg-[#C5A059] transition-colors duration-300">
                <MapPin className="w-7 h-7 text-[#0F4C81] group-hover:text-white transition-colors duration-300" />
              </div>
              <h4 className="text-xl font-display font-black text-[#0F4C81] mb-3 uppercase">Ubicación Privilegiada</h4>
              <p className="text-gray-500 text-sm leading-relaxed font-medium">A orillas del Lago Titicaca, a solo 10 minutos del centro de Puno y con acceso directo a las Islas de los Uros.</p>
            </div>

            {/* Tarjeta 2 */}
            <div className="bg-white p-8 border border-gray-100 shadow-sm hover:shadow-2xl hover:-translate-y-2 hover:border-[#C5A059] transition-all duration-300 group cursor-default">
              <div className="w-14 h-14 bg-[#0F4C81]/5 rounded-xl flex items-center justify-center mb-6 group-hover:bg-[#C5A059] transition-colors duration-300">
                <Star className="w-7 h-7 text-[#0F4C81] group-hover:text-white transition-colors duration-300" />
              </div>
              <h4 className="text-xl font-display font-black text-[#0F4C81] mb-3 uppercase">Arquitectura de Autor</h4>
              <p className="text-gray-500 text-sm leading-relaxed font-medium">Espacios diseñados para marcar la diferencia, con una fusión perfecta entre la tradición andina y el lujo moderno.</p>
            </div>

            {/* Tarjeta 3 */}
            <div className="bg-white p-8 border border-gray-100 shadow-sm hover:shadow-2xl hover:-translate-y-2 hover:border-[#C5A059] transition-all duration-300 group cursor-default">
              <div className="w-14 h-14 bg-[#0F4C81]/5 rounded-xl flex items-center justify-center mb-6 group-hover:bg-[#C5A059] transition-colors duration-300">
                <Heart className="w-7 h-7 text-[#0F4C81] group-hover:text-white transition-colors duration-300" />
              </div>
              <h4 className="text-xl font-display font-black text-[#0F4C81] mb-3 uppercase">Servicio de Excelencia</h4>
              <p className="text-gray-500 text-sm leading-relaxed font-medium">Nuestro equipo está comprometido a brindar una atención personalizada, superando las expectativas de cada visitante.</p>
            </div>

          </div>
        </div>
      </section>

      {/* SECCIÓN 3: INSTALACIONES (Fondo Blanco + Estructura de Título) */}
      <section className="py-24 bg-white border-y border-gray-200">
        <div className="max-w-7xl mx-auto px-6">
          <div className="mb-16">
            <div className="flex items-center gap-3 mb-2">
              <span className="w-8 h-[2px] bg-[#C5A059]" />
              <span className="text-xs font-bold text-[#0F4C81] uppercase tracking-[0.2em]">Instalaciones</span>
            </div>
            <h3 className="text-4xl md:text-5xl font-display font-black text-[#0F4C81] uppercase tracking-tight leading-[1.1]">Lo que nos hace únicos</h3>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
            <div className="bg-[#F4F6F8] p-8 border border-transparent text-center hover:border-[#0F4C81] hover:bg-white hover:shadow-lg transition-all duration-300 group cursor-default">
              <Bed className="w-8 h-8 text-[#0F4C81] mx-auto mb-4 group-hover:scale-110 transition-transform" />
              <h4 className="text-[#0F4C81] font-display font-black uppercase mb-2">123 Habitaciones</h4>
              <p className="text-gray-500 text-xs font-bold tracking-wide uppercase">Vistas al lago y amenities de lujo.</p>
            </div>
            <div className="bg-[#F4F6F8] p-8 border border-transparent text-center hover:border-[#0F4C81] hover:bg-white hover:shadow-lg transition-all duration-300 group cursor-default">
              <Utensils className="w-8 h-8 text-[#0F4C81] mx-auto mb-4 group-hover:scale-110 transition-transform" />
              <h4 className="text-[#0F4C81] font-display font-black uppercase mb-2">Restaurante Los Uros</h4>
              <p className="text-gray-500 text-xs font-bold tracking-wide uppercase">Gastronomía de autor y vistas panorámicas.</p>
            </div>
            <div className="bg-[#F4F6F8] p-8 border border-transparent text-center hover:border-[#0F4C81] hover:bg-white hover:shadow-lg transition-all duration-300 group cursor-default">
              <Users className="w-8 h-8 text-[#0F4C81] mx-auto mb-4 group-hover:scale-110 transition-transform" />
              <h4 className="text-[#0F4C81] font-display font-black uppercase mb-2">Salones de Eventos</h4>
              <p className="text-gray-500 text-xs font-bold tracking-wide uppercase">Espacios para galas y reuniones corporativas.</p>
            </div>
            <div className="bg-[#F4F6F8] p-8 border border-transparent text-center hover:border-[#0F4C81] hover:bg-white hover:shadow-lg transition-all duration-300 group cursor-default">
              <Compass className="w-8 h-8 text-[#0F4C81] mx-auto mb-4 group-hover:scale-110 transition-transform" />
              <h4 className="text-[#0F4C81] font-display font-black uppercase mb-2">Muelle Privado</h4>
              <p className="text-gray-500 text-xs font-bold tracking-wide uppercase">Acceso directo a las Islas de los Uros.</p>
            </div>
          </div>
        </div>
      </section>

      {/* SECCIÓN 4: GALERÍA (Fondo Gris + Estructura de Título) */}
      <section className="py-24 bg-[#F4F6F8]">
        <div className="max-w-7xl mx-auto px-6">
          <div className="mb-16">
            <div className="flex items-center gap-3 mb-2">
              <span className="w-8 h-[2px] bg-[#C5A059]" />
              <span className="text-xs font-bold text-[#0F4C81] uppercase tracking-[0.2em]">Galería</span>
            </div>
            <h3 className="text-4xl md:text-5xl font-display font-black text-[#0F4C81] uppercase tracking-tight leading-[1.1]">Momentos en el Hotel</h3>
          </div>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <div className="relative aspect-square overflow-hidden shadow-lg group cursor-pointer">
              <img src="https://images.unsplash.com/photo-1544144554-41d909fadcf3?auto=format&fit=crop&w=1000&q=80" alt="Hotel" className="object-cover w-full h-full group-hover:scale-110 transition-transform duration-700" />
              <div className="absolute inset-0 bg-[#0F4C81]/10 group-hover:bg-transparent transition-colors duration-300" />
            </div>
            <div className="relative aspect-square overflow-hidden shadow-lg group cursor-pointer">
              <img src="https://images.unsplash.com/photo-1682101835920-b266789beb01?auto=format&fit=crop&w=1000&q=80" alt="Restaurante" className="object-cover w-full h-full group-hover:scale-110 transition-transform duration-700" />
              <div className="absolute inset-0 bg-[#0F4C81]/10 group-hover:bg-transparent transition-colors duration-300" />
            </div>
            <div className="relative aspect-square overflow-hidden shadow-lg group cursor-pointer">
              <img src="https://images.unsplash.com/photo-1716358885123-83f8c8987591?auto=format&fit=crop&w=1000&q=80" alt="Lago" className="object-cover w-full h-full group-hover:scale-110 transition-transform duration-700" />
              <div className="absolute inset-0 bg-[#0F4C81]/10 group-hover:bg-transparent transition-colors duration-300" />
            </div>
            <div className="relative aspect-square overflow-hidden shadow-lg group cursor-pointer">
              <img src="https://images.unsplash.com/photo-1536705284215-000a0c2f0406?auto=format&fit=crop&w=1000&q=80" alt="Habitación" className="object-cover w-full h-full group-hover:scale-110 transition-transform duration-700" />
              <div className="absolute inset-0 bg-[#0F4C81]/10 group-hover:bg-transparent transition-colors duration-300" />
            </div>
          </div>
        </div>
      </section>

      {/* SECCIÓN 5: CTA FINAL (Fondo Blanco + Textura y Hover) */}
      <section className="py-24 bg-white text-center px-6 relative overflow-hidden border-t border-gray-200">
        <div className="absolute inset-0 opacity-[0.02]" style={{ backgroundImage: "radial-gradient(#0F4C81 2px, transparent 2px)", backgroundSize: "30px 30px" }}></div>
        <div className="relative z-10">
          <h2 className="text-4xl md:text-5xl font-display font-black text-[#0F4C81] uppercase tracking-tight mb-6">
            ¿Listo para vivir la experiencia?
          </h2>
          <p className="text-gray-600 mb-10 max-w-xl mx-auto text-base font-medium tracking-wide">
            Descubre nuestros próximos eventos exclusivos o contáctanos para planificar tu visita.
          </p>
          <div className="flex flex-col sm:flex-row justify-center gap-4">
            <Link href="/eventos" className="bg-[#0F4C81] hover:bg-[#C5A059] text-white px-10 py-4 font-bold text-xs tracking-widest uppercase transition-all shadow-lg hover:-translate-y-1 rounded-md">
              Ver Eventos
            </Link>
            <Link href="/contacto" className="bg-transparent border border-[#0F4C81] hover:bg-[#0F4C81] hover:text-white text-[#0F4C81] px-10 py-4 font-bold text-xs tracking-widest uppercase transition-all flex items-center justify-center gap-2 hover:-translate-y-1 rounded-md">
              Contacto <ChevronRight className="w-4 h-4" />
            </Link>
          </div>
        </div>
      </section>

      <PublicFooter />

    </main>
  );
}