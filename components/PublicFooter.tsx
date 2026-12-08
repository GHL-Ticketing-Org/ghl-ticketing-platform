// components/PublicFooter.tsx
// ============================================================
// FOOTER ÚNICO DEL SITIO PÚBLICO
// Home, Eventos (lista y detalle), Nosotros, Contacto, Legal y
// Galería usan exactamente este componente.
// ============================================================

"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Plus } from "lucide-react";
import { PUBLIC_WHATSAPP } from "@/lib/contact";

interface PublicFooterProps {
  /** Solo en Home: abre el modal de Preguntas Frecuentes. */
  onOpenFaq?: () => void;
}

export default function PublicFooter({ onOpenFaq }: PublicFooterProps) {
  // El año se resuelve en el cliente. Calcularlo durante el render hacía
  // que el HTML del servidor y el del cliente pudieran diferir (cambio de
  // año o zona horaria) y React descartara la hidratación.
  const [year, setYear] = useState<number | null>(null);

  useEffect(() => {
    setYear(new Date().getFullYear());
  }, []);

  return (
    <footer className="relative bg-[#0F4C81] pt-16 pb-24 md:pb-8 text-white overflow-hidden">
      {/* Línea superior decorativa */}
      <div className="absolute top-0 left-0 w-full h-[2px] bg-gradient-to-r from-transparent via-[#C5A059]/50 to-transparent"></div>

      <div className="relative z-10 max-w-7xl mx-auto px-6 grid grid-cols-1 md:grid-cols-4 gap-10 md:gap-12 mb-10 md:mb-12 text-center md:text-left">
        {/* Columna 1: Logo y Descripción */}
        <div className="md:col-span-2 flex flex-col items-center md:items-start">
          <Link href="/" className="inline-flex items-baseline gap-2 mb-6 group">
            <span className="text-5xl font-display font-black tracking-widest text-white group-hover:text-[#C5A059] transition-colors duration-300">
              GHL
            </span>
            <span className="text-sm font-bold text-[#C5A059] tracking-[0.3em] uppercase">
              Titicaca
            </span>
          </Link>
          <p className="text-blue-100 text-sm leading-relaxed max-w-sm mb-6 text-center md:text-left">
            Vive experiencias inolvidables en el corazón de los Andes. Un legado
            de lujo, cultura y mística que redefine el entretenimiento premium en
            el Lago Titicaca.
          </p>

          {/* Logos de Pago */}
          <div className="flex flex-col items-center md:items-start">
            <span className="text-[10px] font-bold text-blue-200 mb-2 uppercase tracking-wider">
              Pagos seguros:
            </span>
            <div className="flex flex-wrap justify-center md:justify-start gap-2">
              <div className="bg-white text-[#0A1F2E] font-black text-[10px] px-2 py-1 rounded shadow-sm">
                VISA
              </div>
              <div className="bg-white text-[#0A1F2E] font-black text-[10px] px-2 py-1 rounded shadow-sm">
                MasterCard
              </div>
              <div className="bg-[#7B1FA2] text-white font-black text-[10px] px-2 py-1 rounded shadow-sm">
                YAPE
              </div>
              <div className="bg-[#00C4B4] text-white font-black text-[10px] px-2 py-1 rounded shadow-sm">
                PLIN
              </div>
            </div>
          </div>
        </div>

        {/* Columna 2: Enlaces Legales + Botón FAQ */}
        <div className="flex flex-col items-center md:items-start">
          <h4 className="text-white font-black uppercase tracking-[0.2em] text-xs mb-4">
            Legal
          </h4>
          <div className="grid grid-cols-2 md:flex md:flex-col gap-x-4 gap-y-2 text-xs md:text-sm text-blue-100 w-full max-w-xs md:max-w-none mx-auto md:mx-0 mb-6">
            <Link
              href="/legal/privacidad"
              className="hover:text-[#C5A059] transition-colors duration-300 whitespace-nowrap"
            >
              Política de Privacidad
            </Link>
            <Link
              href="/legal/cookies"
              className="hover:text-[#C5A059] transition-colors duration-300 whitespace-nowrap"
            >
              Política de Cookies
            </Link>
            <Link
              href="/legal/terminos"
              className="hover:text-[#C5A059] transition-colors duration-300 whitespace-nowrap"
            >
              Términos y Condiciones
            </Link>
            <Link
              href="/legal/libro-reclamaciones"
              className="hover:text-[#C5A059] transition-colors duration-300 whitespace-nowrap"
            >
              Libro de Reclamaciones
            </Link>
          </div>

          {onOpenFaq ? (
            <button
              onClick={onOpenFaq}
              className="group flex items-center gap-2 px-4 py-2 bg-white/5 hover:bg-white/10 border border-white/20 rounded-full text-white font-bold text-xs uppercase tracking-wider transition-all duration-300 shadow-sm hover:shadow-md w-fit"
            >
              <Plus className="w-4 h-4 text-[#C5A059] group-hover:rotate-90 transition-transform duration-300" />
              Preguntas Frecuentes
            </button>
          ) : null}
        </div>

        {/* Columna 3: Redes Sociales */}
        <div className="flex flex-col items-center md:items-start">
          <h4 className="text-white font-black uppercase tracking-[0.2em] text-xs mb-4">
            Síguenos
          </h4>
          <div className="flex flex-wrap justify-center md:justify-start gap-3">
            <a
              href="https://www.instagram.com/ghl_lagotiticaca"
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Instagram"
              className="w-10 h-10 rounded-full border border-white/20 flex items-center justify-center text-white hover:text-[#0F4C81] hover:bg-[#C5A059] hover:border-[#C5A059] transition-all duration-300 shadow-lg hover:-translate-y-1"
            >
              <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M12 2.163c3.204 0 3.584.012 4.85.07 3.252.148 4.771 1.691 4.919 4.919.058 1.265.069 1.645.069 4.849 0 3.205-.012 3.584-.069 4.849-.149 3.225-1.664 4.771-4.919 4.919-1.266.058-1.644.07-4.85.07-3.204 0-3.584-.012-4.849-.07-3.26-.149-4.771-1.699-4.919-4.92-.058-1.265-.07-1.644-.07-4.849 0-3.204.013-3.583.07-4.849.149-3.227 1.664-4.771 4.919-4.919 1.266-.057 1.645-.069 4.849-.069zm0-2.163c-3.259 0-3.667.014-4.947.072-4.358.2-6.78 2.618-6.98 6.98-.059 1.281-.073 1.689-.073 4.948 0 3.259.014 3.668.072 4.948.2 4.358 2.618 6.78 6.98 6.98 1.281.058 1.689.072 4.948.072 3.259 0 3.668-.014 4.948-.072 4.354-.2 6.782-2.618 6.979-6.98.059-1.28.073-1.689.073-4.948 0-3.259-.014-3.667-.072-4.947-.196-4.354-2.617-6.78-6.979-6.98-1.281-.059-1.69-.073-4.949-.073zm0 5.838c-3.403 0-6.162 2.759-6.162 6.162s2.759 6.163 6.162 6.163 6.162-2.759 6.162-6.163c0-3.403-2.759-6.162-6.162-6.162zm0 10.162c-2.209 0-4-1.79-4-4 0-2.209 1.791-4 4-4s4 1.791 4 4c0 2.21-1.791 4-4 4zm6.406-11.845c-.796 0-1.441.645-1.441 1.44s.645 1.44 1.441 1.44c.795 0 1.439-.645 1.439-1.44s-.644-1.44-1.439-1.44z"/></svg>
            </a>
            <a
              href="https://www.facebook.com/share/19cj29NtXp/"
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Facebook"
              className="w-10 h-10 rounded-full border border-white/20 flex items-center justify-center text-white hover:text-[#0F4C81] hover:bg-[#C5A059] hover:border-[#C5A059] transition-all duration-300 shadow-lg hover:-translate-y-1"
            >
              <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M9 8h-3v4h3v12h5v-12h3.642l.358-4h-4v-1.667c0-.955.192-1.333 1.115-1.333h2.885v-5h-3.808c-3.596 0-5.192 1.583-5.192 4.615v3.385z"/></svg>
            </a>
            <a
              href="https://www.tiktok.com/@ghl_lagotiticaca"
              target="_blank"
              rel="noopener noreferrer"
              aria-label="TikTok"
              className="w-10 h-10 rounded-full border border-white/20 flex items-center justify-center text-white hover:text-[#0F4C81] hover:bg-[#C5A059] hover:border-[#C5A059] transition-all duration-300 shadow-lg hover:-translate-y-1"
            >
              <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M12.525.02c1.31-.02 2.61-.01 3.91-.02.08 1.53.63 3.09 1.75 4.17 1.12 1.11 2.7 1.62 4.24 1.79v4.03c-1.44-.05-2.89-.35-4.2-.97-.57-.26-1.1-.59-1.62-.93-.01 2.92.01 5.84-.02 8.75-.08 1.4-.54 2.79-1.35 3.94-1.31 1.92-3.58 3.17-5.91 3.21-1.43.08-2.86-.31-4.08-1.03-2.02-1.19-3.44-3.37-3.65-5.71-.02-.5-.03-1-.01-1.49.18-1.9 1.12-3.72 2.58-4.96 1.66-1.44 3.98-2.13 6.15-1.72.02 1.48-.04 2.96-.04 4.44-.99-.32-2.15-.23-3.02.37-.63.41-1.11 1.04-1.36 1.75-.21.51-.15 1.07-.14 1.61.24 1.64 1.82 3.02 3.5 2.87 1.12-.01 2.19-.66 2.77-1.61.19-.33.4-.67.41-1.06.1-1.79.06-3.57.07-5.36.01-4.03-.01-8.05.02-12.07z"/></svg>
            </a>
            <a
              href={`https://wa.me/${PUBLIC_WHATSAPP}`}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="WhatsApp"
              className="w-10 h-10 rounded-full border border-white/20 flex items-center justify-center text-white hover:text-[#0F4C81] hover:bg-[#C5A059] hover:border-[#C5A059] transition-all duration-300 shadow-lg hover:-translate-y-1"
            >
              <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413Z"/></svg>
            </a>
          </div>
        </div>
      </div>

      {/* Barra inferior de Copyright */}
      <div className="relative z-10 max-w-7xl mx-auto px-6 pt-8 border-t border-white/20 flex flex-col md:flex-row justify-between items-center gap-4 text-[10px] md:text-xs text-blue-200 font-medium tracking-wide">
        <p className="text-center md:text-left whitespace-nowrap">
          © {year ?? ""} GHL Lago Titicaca. Todos los derechos reservados.
        </p>
        <div className="flex items-center gap-2">
          <span className="w-1.5 h-1.5 rounded-full bg-[#C5A059]" />
          <p className="uppercase tracking-widest">Diseño Premium</p>
        </div>
      </div>
    </footer>
  );
}
