// app/lab/galeria/page.tsx
"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowRight } from "lucide-react";

export default function LabGaleriaPage() {
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const handleScroll = () => setScrolled(window.scrollY > 50);
    window.addEventListener("scroll", handleScroll);
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  // Fotos de prueba (puedes usar las de tu carpeta public)
  const galleryImages = [
    "/images/fondo-hotel.jpg",
    "/images/poster-prueba.jpg",
    "/images/balsa-totora.png",
    "/images/torito-pucara.png",
    "/images/careta-diablada.png",
    "/images/morenada.png",
    "/images/ekeko.png",
    "/images/zampona.png",
  ];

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
            Galería Instagram
          </h1>
          <p className="mt-8 text-gray-200 text-lg max-w-2xl mx-auto font-light">
            Estructura de Grid perfecto para fotos. Ideal para mostrar Puno y el Hotel.
          </p>
        </div>
      </section>

      {/* GALERÍA TIPO INSTAGRAM */}
      <section className="bg-[#09090B] py-24">
        <div className="max-w-7xl mx-auto px-6 mb-12 text-center">
          <h2 className="text-xs font-black text-accent uppercase tracking-[0.4em] mb-4">Galería GHL</h2>
          <h3 className="text-3xl md:text-5xl font-display font-bold text-white mb-4">Momentos en Puno</h3>
        </div>
        
        {/* GRID DE 3 COLUMNAS (Como Instagram) */}
        <div className="max-w-7xl mx-auto px-6 grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
          {galleryImages.map((img, index) => (
            <div 
              key={index} 
              className="relative aspect-square rounded-xl overflow-hidden bg-[#141414] border border-white/5 group cursor-pointer"
            >
              <img 
                src={img} 
                alt={`Galeria ${index}`} 
                className="object-cover w-full h-full group-hover:scale-110 transition-transform duration-700" 
              />
              {/* Overlay al hacer hover */}
              <div className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 transition-opacity duration-300 flex items-center justify-center">
                <span className="text-white font-bold text-sm tracking-widest uppercase">Ver más</span>
              </div>
            </div>
          ))}
        </div>
      </section>

      <div className="text-center py-12 border-t border-white/10 bg-[#09090B]">
        <Link href="/" className="inline-flex items-center gap-2 text-white bg-primary px-6 py-3 rounded-lg font-bold uppercase text-xs tracking-widest hover:bg-red-700 transition-colors">
          Volver al Home Real <ArrowRight className="w-4 h-4" />
        </Link>
      </div>
    </main>
  );
}