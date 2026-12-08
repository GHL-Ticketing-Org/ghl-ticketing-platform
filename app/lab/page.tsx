// app/lab/page.tsx
"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowRight } from "lucide-react";

// --- COMPONENTE MURO SOCIAL (MASONRY GRID CON VIDEOS) ---
function SocialWall() {
  // Simulamos diferentes alturas para el efecto Masonry
  const wallVideos = [
    { id: 1, aspect: "aspect-[9/16]" },
    { id: 2, aspect: "aspect-[3/4]" },
    { id: 3, aspect: "aspect-[9/16]" },
    { id: 4, aspect: "aspect-[4/5]" },
    { id: 5, aspect: "aspect-[9/16]" },
    { id: 6, aspect: "aspect-[3/4]" },
  ];

  return (
    <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
      {wallVideos.map((video) => (
        <div 
          key={video.id} 
          className={`relative rounded-xl overflow-hidden bg-[#141414] border border-white/5 group shadow-2xl ${video.aspect}`}
        >
          <div className="h-10 w-full bg-[#1A1A1A] flex items-center px-4 gap-3 absolute top-0 z-20">
            <div className="w-2 h-2 rounded-full bg-primary" />
            <span className="text-gray-400 font-bold text-xs tracking-wider">@ghl_titicaca</span>
          </div>
          <div className="relative w-full h-full bg-black">
            <video 
              src={`/videos/evento-${video.id}.mp4`} 
              autoPlay muted loop playsInline 
              poster="/images/fondo-hotel.jpg"
              className="object-cover w-full h-full absolute inset-0 group-hover:scale-105 transition-transform duration-700"
            />
          </div>
        </div>
      ))}
    </div>
  );
}

export default function LabPage() {
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const handleScroll = () => setScrolled(window.scrollY > 50);
    window.addEventListener("scroll", handleScroll);
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  return (
    <main className="min-h-screen bg-[#09090B] text-white overflow-x-hidden">
      
      {/* HEADER TRANSPARENTE */}
      <header className={`fixed top-0 w-full z-50 transition-all duration-500 ${scrolled ? "bg-[#09090B]/90 backdrop-blur-md border-b border-white/10 py-3" : "bg-transparent py-5"}`}>
        <div className="max-w-7xl mx-auto px-6 flex items-center justify-between">
          <Link href="/" className="flex items-center gap-2">
            <span className="text-3xl font-display tracking-widest text-white">GHL</span>
            <span className="text-sm font-bold text-accent tracking-widest uppercase mt-1">Titicaca</span>
          </Link>
          
          <nav className="hidden md:flex gap-8 text-xs font-bold text-gray-300 uppercase tracking-widest">
            <Link href="#" className="hover:text-accent transition-colors">Eventos</Link>
            <Link href="#" className="hover:text-accent transition-colors">Nosotros</Link>
            <Link href="#" className="hover:text-accent transition-colors">Contacto</Link>
          </nav>

          <Link href="/login" className="text-xs font-bold text-gray-400 hover:text-white transition-colors uppercase tracking-widest border border-white/20 px-4 py-2 rounded-full hover:border-primary">
            Acceso Staff
          </Link>
        </div>
      </header>

      {/* HERO CON VIDEO PLACEHOLDER */}
      <section className="relative h-screen w-full flex flex-col justify-center items-center overflow-hidden">
        <div className="absolute inset-0 z-0">
          <video 
            autoPlay muted loop playsInline 
            className="object-cover w-full h-full opacity-60"
          >
            <source src="https://videos.pexels.com/video-files/2098989/2098989-hd_1920_1080_30fps.mp4" type="video/mp4" />
          </video>
          <div className="absolute inset-0 bg-gradient-to-b from-black/80 via-black/40 to-[#09090B]" />
        </div>
        
        <div className="relative z-10 text-center px-4 mt-20 w-full max-w-5xl mx-auto">
          <h2 className="text-accent font-bold tracking-[0.3em] uppercase text-sm mb-6">Prueba de Laboratorio</h2>
          <h1 className="text-6xl md:text-8xl font-display font-black text-white leading-[0.95] tracking-tighter uppercase drop-shadow-2xl">
            Muro Social + Video
          </h1>
          <p className="mt-8 text-gray-200 text-lg max-w-2xl mx-auto font-light">
            Header transparente, video en el Hero y ahora un Muro Social tipo Pinterest con tus videos.
          </p>
        </div>
      </section>

      {/* SECCIÓN CON TEXTURA ANDINA */}
      <section className="relative py-24 bg-[#0A0A0A] border-y border-white/5 px-6 overflow-hidden">
        <div 
          className="absolute inset-0 z-0 opacity-[0.03] pointer-events-none bg-repeat bg-center"
          style={{ backgroundImage: "url('/images/careta-diablada.png')", backgroundSize: '400px' }}
        />
        
        <div className="max-w-7xl mx-auto relative z-10">
          <div className="text-center mb-16">
            <h2 className="text-xs font-black text-accent uppercase tracking-[0.4em] mb-6">Textura Andina</h2>
            <h3 className="text-4xl md:text-6xl font-display font-bold text-white leading-tight mb-6">
              Mística en el Fondo
            </h3>
            <p className="text-gray-400 text-lg max-w-2xl mx-auto">
              La careta de fondo le da el toque de "legado" que buscabas.
            </p>
          </div>
        </div>
      </section>

      {/* 3. MURO SOCIAL (EL NUEVO CARRUSEL) */}
      <section className="bg-[#09090B] py-24">
        <div className="max-w-7xl mx-auto px-6 mb-12 text-center">
          <h2 className="text-xs font-black text-accent uppercase tracking-[0.4em] mb-4">Momentos GHL</h2>
          <h3 className="text-3xl md:text-5xl font-display font-bold text-white mb-4">Vive la Experiencia</h3>
          <p className="text-gray-400 text-lg max-w-xl mx-auto">
            Este es el Muro Social. Usa tus videos reales (`/public/videos/evento-*.mp4`). Si no cargan, verás el poster.
          </p>
        </div>
        
        <div className="max-w-7xl mx-auto px-6">
          <SocialWall />
        </div>
      </section>

      {/* BOTÓN PARA VOLVER */}
      <div className="text-center py-12 border-t border-white/10 bg-[#09090B]">
        <Link href="/" className="inline-flex items-center gap-2 text-white bg-primary px-6 py-3 rounded-lg font-bold uppercase text-xs tracking-widest hover:bg-red-700 transition-colors">
          Volver al Home Real
          <ArrowRight className="w-4 h-4" />
        </Link>
      </div>

    </main>
  );
}