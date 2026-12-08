// app/lab/carrusel/page.tsx
"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowRight } from "lucide-react";

const videos = [1, 2, 3, 4, 5, 6];

function VideoMarquee() {
  return (
    <div className="relative w-full overflow-hidden py-10">
      <div 
        className="absolute inset-0 z-10 pointer-events-none"
        style={{
          maskImage: 'linear-gradient(to right, transparent, black 10%, black 90%, transparent)',
          WebkitMaskImage: 'linear-gradient(to right, transparent, black 10%, black 90%, transparent)'
        }}
      />
      <div className="flex w-max animate-scroll-marquee transform-gpu will-change-transform">
        <div className="flex gap-4 px-2">
          {videos.map((videoIndex) => (
            <div key={`g1-${videoIndex}`} className="relative w-[280px] md:w-[320px] aspect-[9/16] rounded-xl overflow-hidden shrink-0 bg-[#141414] border border-white/5 shadow-2xl">
              <div className="h-10 w-full bg-[#141414] flex items-center px-4 gap-3 shrink-0 border-b border-white/5 absolute top-0 z-20">
                <div className="w-2 h-2 rounded-full bg-primary" />
                <span className="text-gray-400 font-bold text-xs tracking-wider">@ghl_titicaca</span>
              </div>
              <div className="relative w-full h-full bg-black">
                <video 
                  src={`/videos/evento-${videoIndex}.mp4`} 
                  autoPlay muted loop playsInline 
                  poster="/images/fondo-hotel.jpg"
                  className="object-cover w-full h-full absolute inset-0"
                />
              </div>
            </div>
          ))}
        </div>
        <div className="flex gap-4 px-2">
          {videos.map((videoIndex) => (
            <div key={`g2-${videoIndex}`} className="relative w-[280px] md:w-[320px] aspect-[9/16] rounded-xl overflow-hidden shrink-0 bg-[#141414] border border-white/5 shadow-2xl">
              <div className="h-10 w-full bg-[#141414] flex items-center px-4 gap-3 shrink-0 border-b border-white/5 absolute top-0 z-20">
                <div className="w-2 h-2 rounded-full bg-primary" />
                <span className="text-gray-400 font-bold text-xs tracking-wider">@ghl_titicaca</span>
              </div>
              <div className="relative w-full h-full bg-black">
                <video 
                  src={`/videos/evento-${videoIndex}.mp4`} 
                  autoPlay muted loop playsInline 
                  poster="/images/fondo-hotel.jpg"
                  className="object-cover w-full h-full absolute inset-0"
                />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export default function LabCarruselPage() {
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const handleScroll = () => setScrolled(window.scrollY > 50);
    window.addEventListener("scroll", handleScroll);
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  return (
    <main className="min-h-screen bg-[#09090B] text-white overflow-x-hidden">
      <header className={`fixed top-0 w-full z-50 transition-all duration-500 ${scrolled ? "bg-[#09090B]/90 backdrop-blur-md border-b border-white/10 py-3" : "bg-transparent py-5"}`}>
        <div className="max-w-7xl mx-auto px-6 flex items-center justify-between">
          <Link href="/" className="flex items-center gap-2">
            <span className="text-3xl font-display tracking-widest text-white">GHL</span>
            <span className="text-sm font-bold text-accent tracking-widest uppercase mt-1">Titicaca</span>
          </Link>
          <Link href="/login" className="text-xs font-bold text-gray-400 hover:text-white transition-colors uppercase tracking-widest border border-white/20 px-4 py-2 rounded-full hover:border-primary">
            Acceso Staff
          </Link>
        </div>
      </header>

      <section className="relative h-screen w-full flex flex-col justify-center items-center overflow-hidden">
        <div className="absolute inset-0 z-0">
          <video autoPlay muted loop playsInline className="object-cover w-full h-full opacity-60">
            <source src="https://videos.pexels.com/video-files/2098989/2098989-hd_1920_1080_30fps.mp4" type="video/mp4" />
          </video>
          <div className="absolute inset-0 bg-gradient-to-b from-black/80 via-black/40 to-[#09090B]" />
        </div>
        <div className="relative z-10 text-center px-4 mt-20 w-full max-w-5xl mx-auto">
          <h2 className="text-accent font-bold tracking-[0.3em] uppercase text-sm mb-6">Prueba de Laboratorio</h2>
          <h1 className="text-6xl md:text-8xl font-display font-black text-white leading-[0.95] tracking-tighter uppercase drop-shadow-2xl">
            Carrusel de Videos
          </h1>
          <p className="mt-8 text-gray-200 text-lg max-w-2xl mx-auto font-light">
            Estructura clásica. Hero con video y carrusel lineal de videos abajo.
          </p>
        </div>
      </section>

      <section className="bg-[#09090B] py-24">
        <div className="max-w-7xl mx-auto px-6 mb-12 text-center">
          <h2 className="text-xs font-black text-accent uppercase tracking-[0.4em] mb-4">Momentos GHL</h2>
          <h3 className="text-3xl md:text-5xl font-display font-bold text-white mb-4">Vive la Experiencia</h3>
        </div>
        <VideoMarquee />
      </section>

      <div className="text-center py-12 border-t border-white/10 bg-[#09090B]">
        <Link href="/" className="inline-flex items-center gap-2 text-white bg-primary px-6 py-3 rounded-lg font-bold uppercase text-xs tracking-widest hover:bg-red-700 transition-colors">
          Volver al Home Real <ArrowRight className="w-4 h-4" />
        </Link>
      </div>
    </main>
  );
}