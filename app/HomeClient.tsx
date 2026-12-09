  // app/HomeClient.tsx
  "use client";

  import Link from "next/link";
  import Image from "next/image";
  import { useEffect, useState, useRef } from "react";
  import { formatDistanceToNow } from "date-fns";
  import { es } from "date-fns/locale";
  import { Ticket, MapPin, ChevronRight, ChevronLeft, Star, Calendar, ArrowRight, Zap, Utensils, Music, PartyPopper, Sparkles, ArrowUp, Share2, Plus, Minus } from "lucide-react";
  import GalleryModal from "@/components/galeria/GalleryModal";
  import PublicHeader from "@/components/PublicHeader";
  import PublicFooter from "@/components/PublicFooter";
  import { PUBLIC_WHATSAPP } from "@/lib/contact";
  import { PERU_TIME_ZONE } from "@/lib/dates";
  import type { GaleriaCategoriaSlug, GaleriaFeedItem } from "@/lib/galeria-feed";

  // Permanencia exacta de cada evento en el carrusel del Home: 8 s.
  const HERO_ROTATION_MS = 8000;

  // La fecha relativa se calcula en el render a partir de la fecha real de
  // Google (publishedAt), para que "hace 3 días" envejezca correctamente
  // aunque la reseña se haya importado hace meses.
  function formatReviewDate(publishedAt?: string | null, fallback?: string) {
    if (!publishedAt) return fallback || "Reciente";
    const date = new Date(publishedAt);
    if (Number.isNaN(date.getTime())) return fallback || "Reciente";
    return formatDistanceToNow(date, { addSuffix: true, locale: es });
  }

  // --- COMPONENTE CONTADOR MINIMALISTA ---
  function CountdownMinimalista({ targetDate }: { targetDate: Date }) {
    const [timeLeft, setTimeLeft] = useState<{ days: number; hours: number; minutes: number; seconds: number } | null>(null);

    useEffect(() => {
      const calculateTimeLeft = () => {
        const difference = +new Date(targetDate) - +new Date();
        if (difference > 0) {
          setTimeLeft({
            days: Math.floor(difference / (1000 * 60 * 60 * 24)),
            hours: Math.floor((difference / (1000 * 60 * 60)) % 24),
            minutes: Math.floor((difference / 1000 / 60) % 60),
            seconds: Math.floor((difference / 1000) % 60),
          });
        } else {
          setTimeLeft(null);
        }
      };
      calculateTimeLeft();
      const timer = setInterval(calculateTimeLeft, 1000);
      return () => clearInterval(timer);
    }, [targetDate]);

    if (!timeLeft) return <div className="text-white font-bold text-xl tracking-widest uppercase">Evento Finalizado</div>;

    return (
      <div className="flex items-center justify-center gap-2 md:gap-4 font-display font-black text-white">
        <div className="flex flex-col items-center">
          <span className="text-5xl md:text-7xl tabular-nums leading-none [text-shadow:0_2px_10px_rgba(0,0,0,0.45)]">{String(timeLeft.days).padStart(2, '0')}</span>
        </div>
        <span className="text-4xl md:text-6xl pb-2 opacity-50 [text-shadow:0_2px_8px_rgba(0,0,0,0.35)]">:</span>
        <div className="flex flex-col items-center">
          <span className="text-5xl md:text-7xl tabular-nums leading-none [text-shadow:0_2px_10px_rgba(0,0,0,0.45)]">{String(timeLeft.hours).padStart(2, '0')}</span>
        </div>
        <span className="text-4xl md:text-6xl pb-2 opacity-50 [text-shadow:0_2px_8px_rgba(0,0,0,0.35)]">:</span>
        <div className="flex flex-col items-center">
          <span className="text-5xl md:text-7xl tabular-nums leading-none [text-shadow:0_2px_10px_rgba(0,0,0,0.45)]">{String(timeLeft.minutes).padStart(2, '0')}</span>
        </div>
        <span className="text-4xl md:text-6xl pb-2 opacity-50 [text-shadow:0_2px_8px_rgba(0,0,0,0.35)]">:</span>
        <div className="flex flex-col items-center">
          <span className="text-4xl md:text-6xl tabular-nums leading-none text-[#C5A059] [text-shadow:0_2px_10px_rgba(0,0,0,0.45)]">{String(timeLeft.seconds).padStart(2, '0')}</span>
        </div>
      </div>
    );
  }

  // --- DATOS DE LOS VIDEOS (Momentos GHL) ---
  // Las URLs apuntan al bucket "eventos-videos" de Supabase Storage.
  // Proyecto Supabase del clon: nmogfvfkqgjtlavdwmb.
  // La base se construye desde NEXT_PUBLIC_SUPABASE_URL y, si falta en el
  // build, cae explícitamente al proyecto nuevo (nunca al proyecto viejo).
  type SocialNetwork = "tiktok" | "instagram" | "facebook";

  interface VideoItem {
    src: string;
    poster: string;
    network: SocialNetwork;
    link: string;
  }

  const SUPABASE_VIDEO_BASE =
    (
      process.env.NEXT_PUBLIC_SUPABASE_URL ??
      "https://nmgogfvfkqgjtlavdwmb.supabase.co"
    ).replace(/\/$/, "") + "/storage/v1/object/public/eventos-videos";

  const videos: VideoItem[] = [
    {
      src: `${SUPABASE_VIDEO_BASE}/video01.mp4`,
      poster: "/images/videos/video01.webp",
      network: "tiktok",
      link: "https://www.tiktok.com/@ghl_lagotiticaca/video/7697418172365917446?is_from_webapp=1&sender_device=pc",
    },
    {
      src: `${SUPABASE_VIDEO_BASE}/video03.mp4`,
      poster: "/images/videos/video03.webp",
      network: "instagram",
      link: "https://www.instagram.com/reel/DZvftDQpaS2/?utm_source=ig_web_copy_link&rpxt=NTc4MTIwNjQ2YQ==",
    },
    {
      src: `${SUPABASE_VIDEO_BASE}/video05.mp4`,
      poster: "/images/videos/video05.webp",
      network: "facebook",
      link: "https://www.facebook.com/reel/2200840390420192",
    },
    {
      src: `${SUPABASE_VIDEO_BASE}/video02.mp4`,
      poster: "/images/videos/video02.webp",
      network: "tiktok",
      link: "https://www.tiktok.com/@ghl_lagotiticaca/video/7525106685698952453?is_from_webapp=1&sender_device=pc",
    },
    {
      src: `${SUPABASE_VIDEO_BASE}/video04.mp4`,
      poster: "/images/videos/video04.webp",
      network: "instagram",
      link: "https://www.instagram.com/reel/DUWdzU6jvf6/?utm_source=ig_web_copy_link&dlrf=NTc4MTIwNjQ2YQ==",
    },
    {
      src: `${SUPABASE_VIDEO_BASE}/video06.mp4`,
      poster: "/images/videos/video06.webp",
      network: "facebook",
      link: "https://www.facebook.com/reel/707586101916487",
    },
  ];

function VideoMarquee() {
  const [isVisible, setIsVisible] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setIsVisible(true);
          observer.disconnect();
        }
      },
      // Anticipa el montaje del video 200px antes de entrar en pantalla,
      // dejando tiempo a `preload="metadata"` para tener listo el primer frame.
      { threshold: 0, rootMargin: "200px 0px" }
    );
    if (ref.current) observer.observe(ref.current);
    return () => observer.disconnect();
  }, []);

  const socialConfig = {
    tiktok: { name: "TikTok", hoverText: "Ver en TikTok", icon: (
      <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><path d="M12.525.02c1.31-.02 2.61-.01 3.91-.02.08 1.53.63 3.09 1.75 4.17 1.12 1.11 2.7 1.62 4.24 1.79v4.03c-1.44-.05-2.89-.35-4.2-.97-.57-.26-1.1-.59-1.62-.93-.01 2.92.01 5.84-.02 8.75-.08 1.4-.54 2.79-1.35 3.94-1.31 1.92-3.58 3.17-5.91 3.21-1.43.08-2.86-.31-4.08-1.03-2.02-1.19-3.44-3.37-3.65-5.71-.02-.5-.03-1-.01-1.49.18-1.9 1.12-3.72 2.58-4.96 1.66-1.44 3.98-2.13 6.15-1.72.02 1.48-.04 2.96-.04 4.44-.99-.32-2.15-.23-3.02.37-.63.41-1.11 1.04-1.36 1.75-.21.51-.15 1.07-.14 1.61.24 1.64 1.82 3.02 3.5 2.87 1.12-.01 2.19-.66 2.77-1.61.19-.33.4-.67.41-1.06.1-1.79.06-3.57.07-5.36.01-4.03-.01-8.05.02-12.07z"/></svg>
    )},
    instagram: { name: "Instagram", hoverText: "Ver en Instagram", icon: (
      <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><path d="M12 2.163c3.204 0 3.584.012 4.85.07 3.252.148 4.771 1.691 4.919 4.919.058 1.265.069 1.645.069 4.849 0 3.205-.012 3.584-.069 4.849-.149 3.225-1.664 4.771-4.919 4.919-1.266.058-1.644.07-4.85.07-3.204 0-3.584-.012-4.849-.07-3.26-.149-4.771-1.699-4.919-4.92-.058-1.265-.07-1.644-.07-4.849 0-3.204.013-3.583.07-4.849.149-3.227 1.664-4.771 4.919-4.919 1.266-.057 1.645-.069 4.849-.069zm0-2.163c-3.259 0-3.667.014-4.947.072-4.358.2-6.78 2.618-6.98 6.98-.059 1.281-.073 1.689-.073 4.948 0 3.259.014 3.668.072 4.948.2 4.358 2.618 6.78 6.98 6.98 1.281.058 1.689.072 4.948.072 3.259 0 3.668-.014 4.948-.072 4.354-.2 6.782-2.618 6.979-6.98.059-1.28.073-1.689.073-4.948 0-3.259-.014-3.667-.072-4.947-.196-4.354-2.617-6.78-6.979-6.98-1.281-.059-1.69-.073-4.949-.073zm0 5.838c-3.403 0-6.162 2.759-6.162 6.162s2.759 6.163 6.162 6.163 6.162-2.759 6.162-6.163c0-3.403-2.759-6.162-6.162-6.162zm0 10.162c-2.209 0-4-1.79-4-4 0-2.209 1.791-4 4-4s4 1.791 4 4c0 2.21-1.791 4-4 4zm6.406-11.845c-.796 0-1.441.645-1.441 1.44s.645 1.44 1.441 1.44c.795 0 1.439-.645 1.439-1.44s-.644-1.44-1.439-1.44z"/></svg>
    )},
    facebook: { name: "Facebook", hoverText: "Ver en Facebook", icon: (
      <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><path d="M9 8h-3v4h3v12h5v-12h3.642l.358-4h-4v-1.667c0-.955.192-1.333 1.115-1.333h2.885v-5h-3.808c-3.596 0-5.192 1.583-5.192 4.615v3.385z"/></svg>
    )},
  };

  return (
    <div ref={ref} className="relative w-full overflow-hidden py-10 bg-white">
      
      {/* Contenedor del marquee: sin scroll, solo animación CSS pura infinita */}
      <div 
        className="flex w-max animate-scroll-marquee transform-gpu will-change-transform"
        style={{ transform: 'translate3d(0, 0, 0)' }}
      >
        {[1, 2, 3].map((group) => (
          <div key={group} className="flex gap-4 md:gap-6 px-4 md:px-3">
            {videos.map((video, idx) => {
              const social = socialConfig[video.network];
              // El poster vive como fondo del enlace desde el primer render (sin esperar
              // al scroll), evitando el flash negro mientras el <video> monta y arranca.
              return (
                <a 
                  key={`g${group}-${idx}`} 
                  href={video.link}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="relative w-[240px] md:w-[280px] aspect-[9/16] overflow-hidden shrink-0 bg-gray-900 bg-cover bg-center rounded-xl shadow-lg group cursor-pointer border border-gray-200 block"
                  style={{ backgroundImage: `url(${video.poster})` }}
                >
                  {isVisible ? (
                    <video
                      src={video.src}
                      poster={video.poster}
                      autoPlay
                      muted
                      loop
                      playsInline
                      preload="metadata"
                      className="object-cover w-full h-full transition-transform duration-700 group-hover:scale-105"
                    />
                  ) : (
                    <div className="w-full h-full bg-gray-900/20" aria-hidden="true" />
                  )}
                  
                  <div className="absolute top-3 right-3 flex items-center gap-1.5 bg-black/50 backdrop-blur-md px-2.5 py-1 rounded-full text-white text-[10px] font-bold tracking-wider z-20 pointer-events-none">
                    {social.icon}
                    <span className="uppercase">{social.name}</span>
                  </div>

                  <div className="absolute inset-0 bg-[#0A1F2E]/60 opacity-0 group-hover:opacity-100 transition-opacity duration-300 flex items-center justify-center z-30">
                    <span className="text-white text-xs font-black uppercase tracking-widest flex items-center gap-2 bg-[#0F4C81] px-4 py-2 rounded-full shadow-xl transform translate-y-2 group-hover:translate-y-0 transition-all duration-300">
                      {social.icon}
                      {social.hoverText}
                    </span>
                  </div>
                </a>
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
}

  // --- COMPONENTE FAQ ---
  function FAQ() {
    const [openIndex, setOpenIndex] = useState<number | null>(0);
    const faqs = [
      { q: "¿Cómo compro mis entradas?", a: "1. Elige tu evento en la cartelera.\n2. Selecciona tus zonas y extras disponibles.\n3. Paga por Yape o Plin y envía tu comprobante por WhatsApp.\n4. Recibe tus códigos QR por correo electrónico, listos para presentar en la puerta." },
      { q: "¿Cómo recibo mis entradas?", a: "Una vez confirmado el pago por WhatsApp, recibirás un correo electrónico con tus códigos QR únicos. Puedes presentarlos desde tu celular en la puerta del evento." },
      { q: "¿Qué métodos de pago aceptan?", a: "Actualmente aceptamos Yape, Plin y transferencias bancarias. Al finalizar tu reserva, un asesor se contactará contigo para coordinar el pago." },
      { q: "¿Hay devoluciones o cambios?", a: "Las entradas no son reembolsables ni transferibles, salvo en caso de cancelación definitiva del evento por parte de la organización." },
      { q: "¿Los menores de edad pagan?", a: "Depende del evento. Te recomendamos revisar la sección 'Lo que debes saber' en la página de detalle de cada evento para ver las políticas de edad." },
    ];

    return (
      <div className="w-full">
        {faqs.map((faq, idx) => {
          const isOpen = openIndex === idx;
          return (
            <div key={idx} className="border-b border-gray-200 last:border-0">
              <button
                onClick={() => setOpenIndex(isOpen ? null : idx)}
                className="w-full flex items-center justify-between py-6 text-left focus:outline-none group"
              >
                <span className={`font-display font-black text-lg md:text-xl uppercase tracking-wide transition-colors duration-300 ${
                  isOpen ? "text-[#0F4C81]" : "text-[#0A1F2E] group-hover:text-[#0F4C81]"
                }`}>
                  {faq.q}
                </span>
                <span className={`transition-colors duration-300 ${
                  isOpen ? "text-[#C5A059]" : "text-gray-400 group-hover:text-[#C5A059]"
                }`}>
                  {isOpen ? <Minus className="w-6 h-6" /> : <Plus className="w-6 h-6" />}
                </span>
              </button>
              <div className={`overflow-hidden transition-all duration-300 ease-in-out ${
                isOpen ? "max-h-40 opacity-100 pb-6" : "max-h-0 opacity-0"
              }`}>
                <div className="border-l-2 border-[#C5A059] pl-4">
                  <p className="text-gray-600 text-sm leading-relaxed whitespace-pre-line">{faq.a}</p>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    );
  }
  // --- COMPONENTE MODAL FAQ ---
function ModalFAQ({ isOpen, onClose }: { isOpen: boolean; onClose: () => void }) {
  const [openIndex, setOpenIndex] = useState<number | null>(0);
  
  const faqs = [
    { q: "¿Cómo compro mis entradas?", a: "1. Elige tu evento en la cartelera.\n2. Selecciona tus zonas y extras disponibles.\n3. Paga por Yape o Plin y envía tu comprobante por WhatsApp.\n4. Recibe tus códigos QR por correo electrónico, listos para presentar en la puerta." },
    { q: "¿Cómo recibo mis entradas?", a: "Una vez confirmado el pago por WhatsApp, recibirás un correo electrónico con tus códigos QR únicos. Puedes presentarlos desde tu celular en la puerta del evento." },
    { q: "¿Qué métodos de pago aceptan?", a: "Actualmente aceptamos Yape, Plin y transferencias bancarias. Al finalizar tu reserva, un asesor se contactará contigo para coordinar el pago." },
    { q: "¿Hay devoluciones o cambios?", a: "Las entradas no son reembolsables ni transferibles, salvo en caso de cancelación definitiva del evento por parte de la organización." },
    { q: "¿Los menores de edad pagan?", a: "Depende del evento. Te recomendamos revisar la sección 'Lo que debes saber' en la página de detalle de cada evento para ver las políticas de edad." },
  ];

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 sm:p-6">
      {/* Fondo oscuro con Blur */}
      <div 
        className="absolute inset-0 bg-[#0A1F2E]/80 backdrop-blur-sm transition-opacity" 
        onClick={onClose}
      />
      
      {/* Ventana Modal */}
      <div className="relative w-full max-w-2xl bg-white rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[85vh] animate-in fade-in zoom-in-95 duration-300">
        
        {/* Header del Modal */}
        <div className="flex items-center justify-between p-6 border-b border-gray-100 bg-[#F4F6F8]">
          <div>
            <h3 className="text-2xl font-display font-black text-[#0F4C81] uppercase tracking-tight">Preguntas Frecuentes</h3>
            <p className="text-sm text-gray-500 mt-1">Todo lo que necesitas saber antes de comprar.</p>
          </div>
          <button 
            onClick={onClose}
            className="w-10 h-10 flex items-center justify-center rounded-full bg-white shadow-sm border border-gray-200 text-gray-500 hover:text-[#0F4C81] hover:bg-gray-50 transition-colors"
          >
            <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>
            </svg>
          </button>
        </div>

        {/* Contenido (Acordeón) con Scroll interno */}
        <div className="p-6 overflow-y-auto custom-scrollbar">
          {faqs.map((faq, idx) => {
            const isOpen = openIndex === idx;
            return (
              <div key={idx} className="border-b border-gray-200 last:border-0">
                <button
                  onClick={() => setOpenIndex(isOpen ? null : idx)}
                  className="w-full flex items-center justify-between py-4 text-left focus:outline-none group"
                >
                  <span className={`font-display font-black text-base md:text-lg uppercase tracking-wide transition-colors duration-300 ${
                    isOpen ? "text-[#0F4C81]" : "text-[#0A1F2E] group-hover:text-[#0F4C81]"
                  }`}>
                    {faq.q}
                  </span>
                  <span className={`transition-colors duration-300 shrink-0 ml-4 ${
                    isOpen ? "text-[#C5A059]" : "text-gray-400 group-hover:text-[#C5A059]"
                  }`}>
                    {isOpen ? <Minus className="w-5 h-5" /> : <Plus className="w-5 h-5" />}
                  </span>
                </button>
                <div className={`overflow-hidden transition-all duration-300 ease-in-out ${
                  isOpen ? "max-h-60 opacity-100 pb-4" : "max-h-0 opacity-0"
                }`}>
                  <div className="border-l-2 border-[#C5A059] pl-4">
                    <p className="text-gray-600 text-sm leading-relaxed whitespace-pre-line">{faq.a}</p>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* Footer del Modal */}
        <div className="p-6 border-t border-gray-100 bg-[#F4F6F8] text-center">
          <p className="text-sm text-gray-500">¿Aún tienes dudas? Escríbenos por WhatsApp.</p>
        </div>
      </div>
    </div>
  );
}

  // --- COMPONENTE PRINCIPAL ---
  export default function HomeClient({ heroEvents, nextEvent, featuredEvents, eventsByMonth, feedItems = [] }: { heroEvents: any[], nextEvent: any, featuredEvents: any[], eventsByMonth: Record<string, any[]>, feedItems?: GaleriaFeedItem[] }) {
    const [showScrollTop, setShowScrollTop] = useState(false);
    const [currentIndex, setCurrentIndex] = useState(0);
    // Fuerza el rearranque del temporizador cuando el usuario interactúa,
    // incluso si vuelve a elegir el mismo evento.
    const [rotationKey, setRotationKey] = useState(0);
    const [googleReviews, setGoogleReviews] = useState<any[]>([]);
    const [googleRating, setGoogleRating] = useState<number | null>(null);
    const [googleTotal, setGoogleTotal] = useState<number | null>(null);
    const [reviewsSource, setReviewsSource] = useState<string>("");
    const [isReviewsLoading, setIsReviewsLoading] = useState(true);
    const [isFaqOpen, setIsFaqOpen] = useState(false);
    const [isGalleryOpen, setIsGalleryOpen] = useState(false);
    const [activeGalleryCategory, setActiveGalleryCategory] =
      useState<GaleriaCategoriaSlug>("conciertos");

    useEffect(() => {
      const handleScroll = () => {
        setShowScrollTop(window.scrollY > 800);
      };
      window.addEventListener("scroll", handleScroll);
      return () => window.removeEventListener("scroll", handleScroll);
    }, []);

    useEffect(() => {
      async function fetchReviews() {
        try {
          const res = await fetch("/api/reviews");
          const data = await res.json();
          if (!data.error && data.reviews) {
            setGoogleReviews(data.reviews);
            setGoogleRating(data.rating);
            setGoogleTotal(typeof data.total === "number" ? data.total : null);
            setReviewsSource(data.source || "");
          }
        } catch (err) {
          console.error("Error cargando reseñas", err);
        } finally {
          setIsReviewsLoading(false);
        }
      }
      fetchReviews();
    }, []);

    useEffect(() => {
      if (heroEvents.length <= 1) return;
      // Un timeout por diapositiva (no setInterval) evita el desfase
      // acumulado: cada evento programa su relevo desde cero y cualquier
      // cambio de índice (automático o manual) reinicia la cuenta.
      const timer = window.setTimeout(() => {
        setCurrentIndex((prev) => (prev + 1) % heroEvents.length);
      }, HERO_ROTATION_MS);
      return () => window.clearTimeout(timer);
    }, [heroEvents.length, currentIndex, rotationKey]);

    const handleShare = async (slug: string, title: string) => {
      const url = `${window.location.origin}/eventos/${slug}`;
      if (navigator.share) {
        try {
          await navigator.share({ title, url, text: `¡No te pierdas ${title} en GHL Titicaca!` });
        } catch (error) { console.log('Error al compartir', error); }
      } else {
        navigator.clipboard.writeText(url);
        alert("Enlace copiado al portapapeles");
      }
    };

    if (!heroEvents || heroEvents.length === 0) {
      return <div className="p-10 text-center text-gray-500 min-h-screen flex items-center justify-center bg-[#F4F6F8]">No hay eventos disponibles.</div>;
    }

    // Cualquier interacción manual reinicia los 8 s completos: además de
    // mover la diapositiva, bumpea la clave del temporizador.
    const restartRotation = () => setRotationKey((key) => key + 1);
    const nextSlide = () => {
      setCurrentIndex((prev) => (prev + 1) % heroEvents.length);
      restartRotation();
    };
    const prevSlide = () => {
      setCurrentIndex((prev) => (prev - 1 + heroEvents.length) % heroEvents.length);
      restartRotation();
    };

    return (
      <main className="min-h-screen bg-[#F4F6F8] text-gray-900 overflow-x-hidden font-sans">
        
        {/* HEADER ÚNICO DEL SITIO */}
        <PublicHeader
          fomoText={`Ultimas entradas disponibles para ${nextEvent?.title || "nuestros eventos"} - Asegura la tuya ahora!`}
        />

        {/* HERO CARRUSEL */}
        <section className="relative w-full h-[100dvh] min-h-[600px] overflow-hidden bg-[#0A1F2E]">
          {heroEvents.map((event, idx) => {
            const imgSrc = event.bannerImage || event.posterImage || "/images/fondo-hotel.jpg";
            return (
              <div key={idx} className={`absolute inset-0 transition-opacity duration-1000 ease-in-out ${idx === currentIndex ? "opacity-100 z-10" : "opacity-0 z-0"}`}>
                <Image
                  src={imgSrc}
                  alt={event.title}
                  fill
                  priority={idx === 0}
                  sizes="100vw"
                  className="object-cover object-center"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#0A1F2E] via-[#0A1F2E]/30 to-transparent" />
                <div className="absolute inset-0 flex flex-col justify-end pb-32 md:pb-40 px-6 md:px-24 z-20">
                  <div className="max-w-3xl">
                    <div className="inline-block bg-[#C5A059] text-[#0A1F2E] px-4 py-1.5 text-xs font-black tracking-widest uppercase mb-4 shadow-lg">
                      {event.badge || "Próximo Evento"}
                    </div>
                    <h2 className="text-5xl md:text-7xl font-display font-black uppercase text-white leading-[0.9] drop-shadow-2xl mb-4">
                      {event.title}
                    </h2>
                    <div className="flex flex-col md:flex-row items-start md:items-center gap-4 mb-6">
                      <p className="flex items-center gap-2 text-sm font-bold uppercase tracking-widest text-[#C5A059]">
                        <Calendar className="w-5 h-5" /> {new Date(event.startsAt).toLocaleDateString("es-PE", { timeZone: PERU_TIME_ZONE, weekday: "long", day: "numeric", month: "long" }).toUpperCase()}
                      </p>
                    </div>
                    <div className="flex gap-4">
                      <Link prefetch href={`/eventos/${event.slug}`} className="inline-flex items-center gap-3 bg-white hover:bg-[#0F4C81] text-[#0A1F2E] hover:text-white px-8 py-4 text-sm font-black uppercase tracking-widest transition-all duration-300 shadow-xl group rounded-md">
                        Comprar Entradas <Ticket className="w-5 h-5 group-hover:translate-x-1 transition-transform" />
                      </Link>
                      <button onClick={() => handleShare(event.slug, event.title)} className="bg-white/10 hover:bg-white/20 backdrop-blur-md text-white p-4 rounded-xl transition-colors border border-white/20" aria-label="Compartir">
                        <Share2 className="w-5 h-5" />
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
          {heroEvents.length > 1 && (
            <>
              <button onClick={prevSlide} className="absolute left-4 top-1/2 -translate-y-1/2 z-30 bg-white/20 hover:bg-[#C5A059] text-white p-3 rounded-full shadow-xl transition-all backdrop-blur-md hidden md:flex items-center justify-center">
                <ChevronLeft className="w-8 h-8" />
              </button>
              <button onClick={nextSlide} className="absolute right-4 top-1/2 -translate-y-1/2 z-30 bg-white/20 hover:bg-[#C5A059] text-white p-3 rounded-full shadow-xl transition-all backdrop-blur-md hidden md:flex items-center justify-center">
                <ChevronRight className="w-8 h-8" />
              </button>
            </>
          )}
        </section>

        {/* FRANJA DE CATEGORÍAS */}
        <section className="py-6 bg-white border-b border-gray-100">
          <div className="max-w-7xl mx-auto px-6">
            <div className="flex flex-wrap justify-center gap-3 md:gap-4">
              {[
                { name: "Eventos", icon: Calendar },
                { name: "Gastronomía", icon: Utensils },
                { name: "Experiencias", icon: Sparkles },
                { name: "Cultura", icon: Music },
              ].map((cat, idx) => (
                <div key={idx} className="group flex items-center gap-2 px-6 py-2 rounded-full bg-gray-50 border border-gray-200 hover:border-[#0F4C81] hover:bg-white hover:shadow-sm transition-all duration-300 cursor-default">
                  <cat.icon className="w-4 h-4 text-[#0F4C81] group-hover:text-[#C5A059] transition-colors" />
                  <span className="text-xs font-bold uppercase tracking-[0.1em] text-[#0F4C81] group-hover:text-[#C5A059] transition-colors">
                    {cat.name}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* EXPLORA POR CATEGORÍA — Header CENTRADO (impacto) */}
        <section className="bg-[#F4F6F8] py-16 md:py-24 relative overflow-hidden border-t border-gray-200">
          <div className="max-w-7xl mx-auto px-6">
            <div className="text-center mb-12">
              <div className="flex items-center justify-center gap-3 mb-3">
                <span className="w-8 h-[2px] bg-[#C5A059]" />
                <span className="text-xs font-bold text-[#0F4C81] uppercase tracking-[0.3em]">Descubre</span>
                <span className="w-8 h-[2px] bg-[#C5A059]" />
              </div>
              <h2 className="text-3xl md:text-5xl font-display font-black text-[#0F4C81] uppercase tracking-tight">Explora por Categoría</h2>
            </div>
            <div className="hide-scrollbar -mx-6 flex snap-x snap-mandatory gap-4 overflow-x-auto px-6 pb-3 md:mx-0 md:grid md:grid-cols-2 md:gap-6 md:overflow-visible md:px-0 md:pb-0 lg:grid-cols-4">
              {[
                { slug: "conciertos", name: "Conciertos", icon: Music, desc: "Música en vivo", image: "https://images.unsplash.com/photo-1501386761578-eac5c94b800a?q=80&w=800&auto=format&fit=crop" },
                { slug: "gastronomia", name: "Gastronomía", icon: Utensils, desc: "Sabores de autor", image: "https://images.unsplash.com/photo-1414235077428-338989a2e8c0?q=80&w=800&auto=format&fit=crop" },
                { slug: "talleres", name: "Talleres", icon: Sparkles, desc: "Aprende y crea", image: "https://images.unsplash.com/photo-1513364776144-60967b0f800f?q=80&w=800&auto=format&fit=crop" },
                { slug: "fiestas", name: "Fiestas", icon: PartyPopper, desc: "Celebra con nosotros", image: "https://images.unsplash.com/photo-1492684223066-81342ee5ff30?q=80&w=800&auto=format&fit=crop" },
              ].map((cat, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => {
                    setActiveGalleryCategory(cat.slug as GaleriaCategoriaSlug);
                    setIsGalleryOpen(true);
                  }}
                  aria-haspopup="dialog"
                  aria-label={`Abrir galería de ${cat.name}`}
                  className="group relative h-[230px] w-[46vw] min-w-[160px] max-w-[190px] shrink-0 snap-start cursor-pointer overflow-hidden rounded-2xl text-left shadow-lg transition-all duration-300 hover:-translate-y-2 hover:shadow-2xl focus:outline-none focus-visible:ring-2 focus-visible:ring-[#C5A059] focus-visible:ring-offset-2 md:h-[320px] md:w-full md:min-w-0 md:max-w-none"
                >
                  <Image src={cat.image} alt={cat.name} fill sizes="(max-width: 767px) 46vw, 25vw" className="object-cover group-hover:scale-110 transition-transform duration-700" />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#0A1F2E] via-[#0A1F2E]/40 to-transparent opacity-90 group-hover:opacity-100 transition-opacity duration-300" />
                  <div className="absolute inset-0 flex flex-col items-center justify-end pb-5 text-center px-3 md:pb-8 md:px-4">
                    <div className="w-11 h-11 md:w-14 md:h-14 bg-white/10 backdrop-blur-md border border-white/20 rounded-full flex items-center justify-center mb-3 md:mb-4 group-hover:bg-[#C5A059] group-hover:border-[#C5A059] transition-colors duration-300">
                      <cat.icon className="w-5 h-5 md:w-6 md:h-6 text-white" />
                    </div>
                    <h3 className="text-lg md:text-2xl font-display font-black text-white uppercase tracking-wide mb-1">{cat.name}</h3>
                    <p className="text-[10px] md:text-xs text-gray-300 font-medium mb-3 md:mb-4">{cat.desc}</p>
                    <div className="w-0 h-[2px] bg-[#C5A059] group-hover:w-12 transition-all duration-300"></div>
                  </div>
                </button>
              ))}
            </div>
          </div>
        </section>

        {/* BANNER ÚLTIMA LLAMADA — sin marco blanco */}
        {nextEvent && (
          <div className="bg-white py-8">
            <section className="bg-[#0F4C81] border-y border-white/10 py-3 overflow-hidden relative">
              <div className="absolute inset-y-0 left-0 w-24 bg-gradient-to-r from-[#0F4C81] to-transparent z-10 pointer-events-none" />
              <div className="absolute inset-y-0 right-0 w-24 bg-gradient-to-l from-[#0F4C81] to-transparent z-10 pointer-events-none" />
              <div className="flex w-max animate-scroll-marquee transform-gpu will-change-transform">
                {[1, 2, 3].map((group) => (
                  <div key={group} className="flex items-center gap-12 px-6">
                    <div className="flex items-center gap-4 shrink-0">
                      <Zap className="w-4 h-4 text-[#C5A059]" />
                      <p className="text-white font-display font-black text-base md:text-lg uppercase tracking-widest whitespace-nowrap">
                        ¡Última llamada para <span className="text-[#C5A059]">{nextEvent.title}</span>!
                      </p>
                      <p className="text-blue-200 text-xs font-medium whitespace-nowrap hidden md:block">
                        Asegura tu lugar antes de que se agoten las entradas.
                      </p>
                    </div>
                    <span className="w-1.5 h-1.5 rounded-full bg-[#C5A059]/50 shrink-0"></span>
                    <div className="flex items-center gap-4 shrink-0">
                      <span className="text-white font-display font-black text-base md:text-lg uppercase tracking-widest whitespace-nowrap">Compra 100% Segura</span>
                      <p className="text-blue-200 text-xs font-medium whitespace-nowrap hidden md:block">Recibe tus códigos QR al instante.</p>
                    </div>
                    <span className="w-1.5 h-1.5 rounded-full bg-[#C5A059]/50 shrink-0"></span>
                    <div className="shrink-0">
                      <span className="bg-[#C5A059] text-[#0A1F2E] px-5 py-1.5 rounded-full font-black text-[10px] uppercase tracking-widest shadow-md">Comprar Ahora</span>
                    </div>
                    <span className="w-1.5 h-1.5 rounded-full bg-[#C5A059]/50 shrink-0"></span>
                  </div>
                ))}
              </div>
            </section>
          </div>
        )}

        {/* CONTADOR — Header IZQUIERDA (contenido) */}
        {nextEvent && (
          <section className="relative w-full h-[70vh] min-h-[550px] overflow-hidden bg-[#0A1F2E]">
            <Image src={nextEvent.bannerImage || nextEvent.posterImage || "/images/fondo-hotel.jpg"} alt={nextEvent.title} fill className="object-cover object-center" />
            <div className="absolute inset-0 bg-gradient-to-r from-black/80 via-black/30 to-transparent w-full md:w-3/5" />
            <div className="relative z-10 h-full max-w-7xl mx-auto px-6 md:px-16 flex flex-col justify-center items-start text-left">
              <div className="flex items-center gap-3 mb-3">
                <span className="w-8 h-[2px] bg-[#C5A059] drop-shadow-md" />
                <span className="text-[10px] font-bold text-[#C5A059] uppercase tracking-[0.3em] drop-shadow-[0_2px_2px_rgba(0,0,0,1)]">El evento más esperado</span>
              </div>
              <h2 className="text-4xl md:text-6xl lg:text-7xl font-display font-black text-white uppercase tracking-tight mb-8 max-w-2xl drop-shadow-[0_4px_10px_rgba(0,0,0,1)]">
                {nextEvent.title}
              </h2>
              <div className="mb-10">
                <CountdownMinimalista key={nextEvent.id} targetDate={new Date(nextEvent.startsAt)} />
              </div>
              <Link prefetch href={`/eventos/${nextEvent.slug}`} className="inline-flex items-center gap-2 bg-[#0F4C81] hover:bg-[#C5A059] text-white font-black py-4 px-10 uppercase tracking-widest text-sm transition-all duration-300 shadow-[0_10px_30px_rgba(0,0,0,0.5)] rounded-md border border-white/10 group">
                Comprar Tickets <Ticket className="w-5 h-5 group-hover:translate-x-1 transition-transform" />
              </Link>
            </div>
          </section>
        )}

        {/* LISTA DE EVENTOS POR MES — Header IZQUIERDA (contenido) */}
        <section className="py-16 md:py-24 bg-[#F4F6F8]">
          <div className="max-w-7xl mx-auto px-6">
            <div className="mb-12">
              <div className="flex items-center gap-3 mb-3">
                <span className="w-8 h-[2px] bg-[#C5A059]" />
                <span className="text-xs font-bold text-[#0F4C81] uppercase tracking-[0.3em]">Explora el calendario</span>
              </div>
              <h2 className="text-3xl md:text-5xl font-display font-black text-[#0F4C81] uppercase tracking-tight">Todos los Eventos</h2>
            </div>
            <div className="space-y-10">
              {Object.entries(eventsByMonth).map(([month, monthEvents]) => (
                <div key={month}>
                  <h3 className="text-xl md:text-2xl font-display font-black text-[#0A1F2E] uppercase tracking-wide mb-4">{month}</h3>
                  <div className="flex flex-col gap-3">
                    {monthEvents.map((event) => {
                      const eventDate = new Date(event.startsAt);
                      const day = Number(eventDate.toLocaleDateString("es-PE", { timeZone: PERU_TIME_ZONE, day: "numeric" }));
                      const monthShort = eventDate.toLocaleDateString("es-PE", { timeZone: PERU_TIME_ZONE, month: "short" }).toUpperCase().replace(".", "");
                      const weekday = eventDate.toLocaleDateString("es-PE", { timeZone: PERU_TIME_ZONE, weekday: "short" }).toUpperCase().replace(".", "");
                      return (
  <Link 
    key={event.id} 
    prefetch
    href={`/eventos/${event.slug}`} 
    className="group flex flex-row items-center bg-white rounded-xl shadow-sm hover:shadow-md transition-all duration-300 border border-gray-200 p-3 md:p-4 gap-3 md:gap-4"
  >
    {/* 1. Fecha */}
    <div className="flex flex-col items-center justify-center w-12 md:w-20 shrink-0 text-center">
      <span className="text-[9px] md:text-[10px] font-bold text-gray-400 uppercase tracking-widest">{weekday}</span>
      <span className="text-2xl md:text-4xl font-display font-black text-[#0A1F2E] leading-none">{day}</span>
      <span className="text-[9px] md:text-[10px] font-bold text-gray-400 uppercase tracking-widest">{monthShort}</span>
    </div>

    {/* 2. Imagen */}
    <div className="relative w-20 h-14 md:w-32 md:h-20 shrink-0 rounded-lg overflow-hidden">
      <Image 
        src={event.bannerImage || event.posterImage || "/images/fondo-hotel.jpg"} 
        alt={event.title} 
        fill 
        className="object-cover group-hover:scale-110 transition-transform duration-500" 
      />
    </div>

    {/* 3. Información (Título + Ubicación) */}
    <div className="flex-1 text-left min-w-0 px-1">
      <h4 className="text-sm md:text-lg font-display font-black text-[#0A1F2E] group-hover:text-[#0F4C81] transition-colors uppercase tracking-tight line-clamp-2 md:line-clamp-1 leading-tight">
        {event.title}
      </h4>
      <p className="text-[10px] md:text-xs text-gray-500 font-bold uppercase tracking-widest flex items-center gap-1 mt-1">
        <MapPin className="w-3 h-3 text-[#C5A059] shrink-0" /> GHL Lago Titicaca
      </p>
    </div>

    {/* 4. Botón (Compacto en móvil, completo en PC) */}
    <div className="shrink-0 pr-1 md:pr-2">
      {/* En móvil: Solo el ícono de Ticket. En PC: Texto completo */}
      <span className="flex items-center justify-center bg-[#0F4C81] group-hover:bg-[#C5A059] text-white rounded-md transition-colors duration-300 w-8 h-8 md:w-auto md:h-auto md:px-6 md:py-3">
        <Ticket className="w-4 h-4 md:hidden" />
        <span className="hidden md:block text-xs font-bold uppercase tracking-widest">Entradas Aquí</span>
      </span>
    </div>
  </Link>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* MOMENTOS GHL — Header IZQUIERDA (contenido) + h2 */}
        <section className="py-16 md:py-24 bg-white overflow-hidden">
          <div className="max-w-7xl mx-auto px-6 mb-12 flex flex-col md:flex-row md:items-end justify-between gap-6">
            <div>
              <div className="flex items-center gap-3 mb-3">
                <span className="w-8 h-[2px] bg-[#C5A059]" />
                <span className="text-xs font-bold text-[#0F4C81] uppercase tracking-[0.3em]">Galería de Experiencias</span>
              </div>
              <h2 className="text-3xl md:text-5xl font-display font-black text-[#0F4C81] uppercase tracking-tight">Momentos GHL</h2>
            </div>
            <a href="https://www.instagram.com/ghl_lagotiticaca" target="_blank" rel="noopener noreferrer" className="group inline-flex items-center gap-2 text-sm font-bold text-[#0F4C81] hover:text-[#C5A059] uppercase tracking-widest transition-colors border-b border-[#0F4C81]/30 hover:border-[#C5A059] pb-1 w-fit">
              Ver todo en @ghl_lagotiticaca <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
            </a>
          </div>
          <VideoMarquee />
        </section>

        {/* TESTIMONIOS GOOGLE — Header CENTRADO (impacto) */}
        <section className="bg-[#F4F6F8] py-16 md:py-24 relative overflow-hidden border-t border-gray-200">
          <div className="relative z-10 max-w-7xl mx-auto px-6 mb-12 text-center">
            <div className="flex items-center justify-center gap-3 mb-3">
              <span className="w-8 h-[2px] bg-[#C5A059]" />
              <span className="text-xs font-bold text-[#0F4C81] uppercase tracking-[0.3em]">Prueba Social</span>
              <span className="w-8 h-[2px] bg-[#C5A059]" />
            </div>
            <h2 className="text-3xl md:text-5xl font-display font-black text-[#0F4C81] uppercase tracking-tight mb-4">Lo que dicen nuestros invitados</h2>
            {googleRating && (
              <div className="flex items-center justify-center gap-2 mb-4">
                <span className="text-2xl font-bold text-[#0A1F2E]">{googleRating} / 5</span>
                <div className="flex text-[#C5A059]">
                  {[1,2,3,4,5].map(s => <Star key={s} className={`w-6 h-6 ${s <= Math.round(googleRating) ? "fill-current" : ""}`} />)}
                </div>
                <span className="text-sm text-gray-500 font-medium ml-2">
                  {reviewsSource === "fallback"
                    ? "(Testimonios de nuestros huéspedes)"
                    : googleTotal
                      ? `(Basado en ${googleTotal.toLocaleString("es-PE")} reseñas de Google Maps)`
                      : "(Basado en reseñas de Google Maps)"}
                </span>
              </div>
            )}
          </div>
          <div className="relative w-full overflow-hidden group/marquee">
            <div className="absolute inset-y-0 left-0 w-24 md:w-48 bg-gradient-to-r from-[#F4F6F8] to-transparent z-10 pointer-events-none" />
            <div className="absolute inset-y-0 right-0 w-24 md:w-48 bg-gradient-to-l from-[#F4F6F8] to-transparent z-10 pointer-events-none" />
            <div className="flex w-max animate-reviews-marquee group-hover/marquee:[animation-play-state:paused]">
              {isReviewsLoading && googleReviews.length === 0
                ? [1, 2, 3, 4].map((item) => (
                    <div
                      key={`review-skeleton-${item}`}
                      className="w-[320px] md:w-[380px] shrink-0 mx-3 bg-white rounded-2xl p-6 flex flex-col shadow-md border border-gray-100 animate-pulse"
                    >
                      <div className="flex items-center gap-4 mb-4">
                        <div className="w-12 h-12 rounded-full bg-gray-200" />
                        <div className="flex-1 space-y-2">
                          <div className="h-3 w-24 rounded bg-gray-200" />
                          <div className="h-2.5 w-16 rounded bg-gray-200" />
                        </div>
                      </div>
                      <div className="h-3 w-24 rounded bg-gray-200 mb-3" />
                      <div className="space-y-2">
                        <div className="h-3 w-full rounded bg-gray-200" />
                        <div className="h-3 w-5/6 rounded bg-gray-200" />
                        <div className="h-3 w-2/3 rounded bg-gray-200" />
                      </div>
                    </div>
                  ))
                : [...googleReviews, ...googleReviews].map((review, idx) => (
                <a key={idx} href={review.link} target="_blank" rel="noopener noreferrer" className="w-[320px] md:w-[380px] shrink-0 mx-3 bg-white rounded-2xl p-6 flex flex-col hover:-translate-y-1 transition-all duration-300 group/card cursor-pointer shadow-md hover:shadow-xl border border-gray-100">
                  <div className="flex items-center gap-4 mb-4">
                    <img src={review.photo} alt={review.author} className="w-12 h-12 rounded-full object-cover border-2 border-[#C5A059]" />
                    <div>
                      <p className="text-[#0A1F2E] font-bold text-sm uppercase tracking-wider">{review.author}</p>
                      <p className="text-gray-500 text-xs">{formatReviewDate(review.publishedAt, review.time)}</p>
                    </div>
                    <svg className="w-5 h-5 ml-auto opacity-40 group-hover/card:opacity-100 transition-opacity" viewBox="0 0 24 24" fill="currentColor">
                      <path d="M12.24 10.285V14.4h6.806c-.275 1.765-2.056 5.174-6.806 5.174-4.095 0-7.439-3.389-7.439-7.574s3.345-7.574 7.439-7.574c2.33 0 3.891.989 4.785 1.849l3.254-3.138C18.189 1.186 15.479 0 12.24 0c-6.635 0-12 5.365-12 12s5.365 12 12 12c6.926 0 11.52-4.869 11.52-11.726 0-.788-.085-1.39-.189-1.989H12.24z" />
                    </svg>
                  </div>
                  <div className="flex gap-1 mb-3 text-[#C5A059]">
                    {[1,2,3,4,5].map(s => <Star key={s} className={`w-4 h-4 ${s <= review.rating ? "fill-current" : ""}`} />)}
                  </div>
                  <p className="text-gray-600 text-sm italic leading-relaxed line-clamp-4 flex-grow">
                    {review.text?.trim()
                      ? `"${review.text}"`
                      : "Reseña sin comentario."}
                  </p>
                  <div className="mt-6 pt-4 border-t border-gray-100 text-[10px] font-bold text-[#0F4C81] uppercase tracking-widest flex items-center gap-1 group-hover/card:text-[#C5A059] transition-colors">
                    Ver reseña original <ArrowRight className="w-3 h-3" />
                  </div>
                </a>
              ))}
            </div>
          </div>
        </section>

        {/* MAPA — Header IZQUIERDA (contenido) */}
        <section className="py-16 md:py-24 bg-white">
          <div className="max-w-7xl mx-auto px-6 grid grid-cols-1 lg:grid-cols-2 gap-12 md:gap-16 items-center">
            <div>
              <div className="flex items-center gap-3 mb-3">
                <span className="w-8 h-[2px] bg-[#C5A059]" />
                <span className="text-xs font-bold text-[#0F4C81] uppercase tracking-[0.3em]">Visítanos</span>
              </div>
              <h2 className="text-3xl md:text-5xl font-display font-black text-[#0F4C81] uppercase tracking-tight mb-6">Cómo Llegar</h2>
              <p className="text-gray-600 mb-8 leading-relaxed">
                Nos encontramos en el corazón del Lago Titicaca, en la exclusiva Isla Esteves. Un espacio diseñado para que disfrutes de la mejor vista y experiencia.
              </p>
              <div className="bg-white p-5 rounded-xl shadow-sm mb-8 flex items-start gap-4 border-l-2 border-[#C5A059]/50">
                <MapPin className="w-6 h-6 text-[#0F4C81] shrink-0 mt-1" />
                <div>
                  <p className="font-bold text-[#0A1F2E] text-lg font-display uppercase tracking-wide">Hotel GHL Lago Titicaca</p>
                  <p className="text-gray-500 text-sm font-medium">Isla Esteves, Puno, Perú</p>
                </div>
              </div>
              <a href="https://maps.google.com" target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 bg-[#0F4C81] hover:bg-[#C5A059] text-white px-8 py-3.5 text-sm font-bold uppercase tracking-widest transition-all shadow-md group rounded-md">
                Abrir en Google Maps <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
              </a>
            </div>
            <div className="relative w-full aspect-square md:aspect-video rounded-2xl overflow-hidden shadow-2xl border-8 border-white bg-gray-200">
              <iframe
                src="https://www.google.com/maps/embed?pb=!1m18!1m12!1m3!1d15318.755528670193!2d-69.990238!3d-15.825580!2m3!1f0!2f0!3f0!3m2!1i1024!2i768!4f13.1!3m3!1m2!1s0x915d700000000001%3A0x0!2sIsla%20Esteves%2C%20Puno!5e0!3m2!1ses!2spe!4v1610000000000!5m2!1ses!2spe"
                width="100%"
                height="100%"
                style={{ border: 0 }}
                allowFullScreen
                loading="lazy"
                referrerPolicy="no-referrer-when-downgrade"
              ></iframe>
            </div>
          </div>
        </section>
        
      <ModalFAQ isOpen={isFaqOpen} onClose={() => setIsFaqOpen(false)} />
      <PublicFooter onOpenFaq={() => setIsFaqOpen(true)} />

        {/* BOTONES FLOTANTES */}
        <div className="fixed bottom-6 right-6 z-[100] flex flex-col gap-4 items-center">
          {showScrollTop && (
            <button
              onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
              className="w-12 h-12 flex items-center justify-center bg-[#0F4C81] text-white rounded-full shadow-xl hover:bg-[#C5A059] hover:-translate-y-1 transition-all duration-300"
              aria-label="Volver arriba"
            >
              <ArrowUp className="w-5 h-5" />
            </button>
          )}
          <a
            href={`https://wa.me/${PUBLIC_WHATSAPP}?text=${encodeURIComponent("Hola, quisiera más información sobre los eventos de Hotel Lago Titicaca")}`}
            target="_blank"
            rel="noopener noreferrer"
            className="w-14 h-14 flex items-center justify-center bg-[#25D366] hover:bg-[#1ebe5d] text-white rounded-full shadow-2xl transition-all duration-300 hover:scale-110"
            aria-label="Contactar por WhatsApp"
          >
            <svg xmlns="http://www.w3.org/2000/svg" width="28" height="28" viewBox="0 0 24 24" fill="currentColor">
              <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413Z"/>
            </svg>
          </a>
        </div>

        <GalleryModal
          isOpen={isGalleryOpen}
          category={activeGalleryCategory}
          items={feedItems}
          onClose={() => setIsGalleryOpen(false)}
          onCategoryChange={setActiveGalleryCategory}
        />

      </main>
    );
  }
