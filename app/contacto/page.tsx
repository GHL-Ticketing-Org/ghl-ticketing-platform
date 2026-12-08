// app/contacto/page.tsx
"use client";

import Link from "next/link";
import Image from "next/image";
import { useRef, useState } from "react";
import { Loader2, Phone, Mail, MapPin, Clock, Globe, Send, ChevronRight, ChevronDown, Star, Search, ArrowRight, User, CheckCircle2, AlertCircle, MessageCircle } from "lucide-react";
import { toast } from "sonner";
import PublicHeader from "@/components/PublicHeader";
import PublicFooter from "@/components/PublicFooter";
import { PUBLIC_PHONE_DISPLAY, PUBLIC_WHATSAPP } from "@/lib/contact";

const CONTACT_ERROR_MESSAGE =
  "Hubo un problema al enviar tu mensaje. Por favor, contáctanos por WhatsApp.";

const WHATSAPP_CONTACT_URL = `https://wa.me/${PUBLIC_WHATSAPP}?text=${encodeURIComponent(
  "Hola, quiero hacer una consulta sobre un evento."
)}`;

type ContactFeedback =
  | { type: "success"; message: string }
  | { type: "error"; message: string };

export default function ContactoPage() {
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const [sending, setSending] = useState(false);
  const [feedback, setFeedback] = useState<ContactFeedback | null>(null);

  const handleContactSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (sending) return;

    const form = event.currentTarget;
    const formData = new FormData(form);
    const payload = {
      name: String(formData.get("name") ?? ""),
      email: String(formData.get("email") ?? ""),
      subject: String(formData.get("subject") ?? ""),
      message: String(formData.get("message") ?? ""),
    };

    setSending(true);
    setFeedback(null);

    try {
      const response = await fetch("/api/contacto", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const result = (await response.json().catch(() => null)) as
        | { success?: boolean; error?: string }
        | null;

      if (response.ok && result?.success) {
        setFeedback({
          type: "success",
          message: "¡Mensaje enviado! Te responderemos pronto.",
        });
        toast.success("¡Mensaje enviado!", {
          description: "Te responderemos pronto.",
        });
        formRef.current?.reset();
      } else {
        const message = result?.error || CONTACT_ERROR_MESSAGE;
        setFeedback({ type: "error", message });
        toast.error("No se pudo enviar", { description: message });
      }
    } catch {
      setFeedback({ type: "error", message: CONTACT_ERROR_MESSAGE });
      toast.error("No se pudo enviar", { description: CONTACT_ERROR_MESSAGE });
    } finally {
      setSending(false);
    }
  };

  // Fotografías reales del hotel y del Lago Titicaca (Puno).
  const heroImages = [
    "https://images.unsplash.com/photo-1544144554-41d909fadcf3?auto=format&fit=crop&w=1600&q=80",
    "https://images.unsplash.com/photo-1716358885123-83f8c8987591?auto=format&fit=crop&w=1600&q=80",
    "https://images.unsplash.com/photo-1682101835920-b266789beb01?auto=format&fit=crop&w=1600&q=80",
    "https://images.unsplash.com/photo-1536705284215-000a0c2f0406?auto=format&fit=crop&w=1600&q=80",
  ];

  // Función para scroll manual en el carrusel del Hero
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

      {/* HERO: CARRUSEL MANUAL (Igual al de Eventos y Nosotros) */}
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
              <span className="text-xs font-bold text-[#C5A059] uppercase tracking-[0.3em]">Estamos para servirte</span>
            </div>
            
            <h1 className="text-5xl md:text-6xl lg:text-7xl font-display font-black text-white uppercase tracking-tight leading-[0.95] mb-6 drop-shadow-xl">
              Hablemos<br/>
              <span className="text-[#0F4C81]">del Evento</span>
            </h1>
            
            <p className="text-gray-300 text-base leading-relaxed mb-8 max-w-sm drop-shadow-md">
              Nuestro equipo de ejecutivos está listo para ayudarte a planificar la experiencia perfecta en el Lago Titicaca.
            </p>
            
            <a href="#formulario" className="inline-flex items-center gap-2 text-white font-bold uppercase tracking-widest text-xs border-b border-[#C5A059] pb-1 hover:text-[#C5A059] transition-colors drop-shadow-sm">
              Escríbenos ahora <ArrowRight className="w-4 h-4" />
            </a>
          </div>

          {/* Columna Derecha: Carrusel Manual */}
          <div className="w-full lg:w-[62%] relative">
            <button onClick={() => scroll("left")} className="absolute -left-6 top-1/2 -translate-y-1/2 z-20 bg-black/40 hover:bg-[#0F4C81] text-white p-3 rounded-full shadow-xl transition-all border border-white/20 hidden md:flex items-center justify-center backdrop-blur-md">
              <ChevronRight className="w-6 h-6 rotate-180" />
            </button>

            <div ref={scrollContainerRef} className="flex gap-6 overflow-x-auto snap-x snap-mandatory" style={{ scrollbarWidth: 'none', msOverflowStyle: 'none' }}>
              {heroImages.map((imgSrc, idx) => (
                <div key={idx} className="snap-center shrink-0 w-[280px] md:w-[320px] h-[450px] rounded-xl overflow-hidden relative group shadow-2xl border border-white/10 cursor-pointer">
                  <Image src={imgSrc} alt={`GHL ${idx}`} fill sizes="(max-width: 768px) 100vw, 33vw" className="object-cover group-hover:scale-110 transition-transform duration-700" />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/10 to-transparent opacity-90 group-hover:opacity-100 transition-opacity duration-300" />
                  <div className="absolute bottom-0 left-0 w-full p-6 text-left text-white">
                    <span className="text-[10px] font-bold text-white/70 uppercase tracking-widest mb-2 block">GHL Titicaca</span>
                    <h3 className="text-2xl font-display font-black uppercase leading-tight mb-2">
                      {idx === 0 ? "El Lago" : idx === 1 ? "El Hotel" : idx === 2 ? "Las Vistas" : "Los Detalles"}
                    </h3>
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

      {/* SECCIÓN DE CONTACTO (INFO + FORMULARIO) */}
      <section id="formulario" className="py-24 bg-white">
        <div className="max-w-7xl mx-auto px-6 grid grid-cols-1 lg:grid-cols-2 gap-16">
          
          {/* Columna Izquierda: Información */}
          <div>
            <div className="mb-10">
              <div className="flex items-center gap-3 mb-2">
                <span className="w-8 h-[2px] bg-[#C5A059]" />
                <span className="text-xs font-bold text-[#0F4C81] uppercase tracking-[0.2em]">Información de Contacto</span>
              </div>
              <h2 className="text-4xl md:text-5xl font-display font-black text-[#0F4C81] uppercase tracking-tight leading-[1.1]">
                ¿Tienes dudas o quieres <span className="text-[#C5A059]">cotizar un evento?</span>
              </h2>
            </div>
            
            <p className="text-gray-600 text-lg leading-relaxed mb-12 font-medium">
              Nuestro equipo de ejecutivos está listo para ayudarte a planificar la experiencia perfecta en el Lago Titicaca. Contáctanos por cualquiera de nuestros canales.
            </p>

            <div className="space-y-8">
              {/* Ítem 1 */}
              <div className="flex items-start gap-5 group">
                <div className="bg-[#F4F6F8] p-4 rounded-xl border border-transparent group-hover:border-[#C5A059] group-hover:bg-white shadow-sm group-hover:shadow-md transition-all duration-300">
                  <MapPin className="w-6 h-6 text-[#0F4C81] group-hover:scale-110 transition-transform" />
                </div>
                <div>
                  <h4 className="text-[#0F4C81] font-display font-black uppercase mb-1">Ubicación</h4>
                  <p className="text-gray-500 font-medium text-sm">Isla Esteves S/N, Lago Titicaca</p>
                  <p className="text-gray-500 font-medium text-sm">Puno, Perú</p>
                </div>
              </div>

              {/* Ítem 2 */}
              <div className="flex items-start gap-5 group">
                <div className="bg-[#F4F6F8] p-4 rounded-xl border border-transparent group-hover:border-[#C5A059] group-hover:bg-white shadow-sm group-hover:shadow-md transition-all duration-300">
                  <Phone className="w-6 h-6 text-[#0F4C81] group-hover:scale-110 transition-transform" />
                </div>
                <div>
                  <h4 className="text-[#0F4C81] font-display font-black uppercase mb-1">Teléfono</h4>
                  <p className="text-gray-500 font-medium text-sm">+51 51367780</p>
                  <p className="text-gray-500 font-medium text-sm">{PUBLIC_PHONE_DISPLAY} (WhatsApp)</p>
                </div>
              </div>

              {/* Ítem 3 */}
              <div className="flex items-start gap-5 group">
                <div className="bg-[#F4F6F8] p-4 rounded-xl border border-transparent group-hover:border-[#C5A059] group-hover:bg-white shadow-sm group-hover:shadow-md transition-all duration-300">
                  <Mail className="w-6 h-6 text-[#0F4C81] group-hover:scale-110 transition-transform" />
                </div>
                <div>
                  <h4 className="text-[#0F4C81] font-display font-black uppercase mb-1">Correo</h4>
                  <p className="text-gray-500 font-medium text-sm">reservas@ghllagotiticaca.com</p>
                  <p className="text-gray-500 font-medium text-sm">eventos@ghllagotiticaca.com</p>
                </div>
              </div>

              {/* Ítem 4 */}
              <div className="flex items-start gap-5 group">
                <div className="bg-[#F4F6F8] p-4 rounded-xl border border-transparent group-hover:border-[#C5A059] group-hover:bg-white shadow-sm group-hover:shadow-md transition-all duration-300">
                  <Clock className="w-6 h-6 text-[#0F4C81] group-hover:scale-110 transition-transform" />
                </div>
                <div>
                  <h4 className="text-[#0F4C81] font-display font-black uppercase mb-1">Horarios</h4>
                  <p className="text-gray-500 font-medium text-sm">Lunes a Domingo</p>
                  <p className="text-gray-500 font-medium text-sm">08:00 Hrs - 22:00 Hrs</p>
                </div>
              </div>
            </div>
          </div>

          {/* Columna Derecha: Formulario Premium */}
          <div className="bg-[#F4F6F8] p-8 md:p-12 rounded-3xl border border-gray-200 shadow-xl relative overflow-hidden">
            {/* Detalle decorativo sutil en el fondo */}
            <div className="absolute top-0 right-0 w-64 h-64 bg-[#0F4C81]/5 rounded-full blur-3xl -translate-y-1/2 translate-x-1/2 pointer-events-none" />
            
            <h3 className="text-2xl font-display font-black text-[#0F4C81] mb-8 uppercase tracking-tight relative z-10">Envíanos un mensaje</h3>
            
            <form ref={formRef} className="space-y-5 relative z-10" onSubmit={handleContactSubmit}>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                <div>
                  <label htmlFor="contact-name" className="block text-[10px] font-bold text-[#0F4C81] uppercase tracking-widest mb-2">Nombre Completo</label>
                  <input id="contact-name" name="name" type="text" required minLength={2} maxLength={120} autoComplete="name" placeholder="Tu nombre" disabled={sending} className="w-full bg-white border border-gray-200 p-4 text-gray-900 focus:border-[#0F4C81] focus:ring-1 focus:ring-[#0F4C81] outline-none transition-all font-medium rounded-lg shadow-sm disabled:opacity-60" />
                </div>
                <div>
                  <label htmlFor="contact-email" className="block text-[10px] font-bold text-[#0F4C81] uppercase tracking-widest mb-2">Correo Electrónico</label>
                  <input id="contact-email" name="email" type="email" required maxLength={180} autoComplete="email" placeholder="tu@email.com" disabled={sending} className="w-full bg-white border border-gray-200 p-4 text-gray-900 focus:border-[#0F4C81] focus:ring-1 focus:ring-[#0F4C81] outline-none transition-all font-medium rounded-lg shadow-sm disabled:opacity-60" />
                </div>
              </div>
              
              <div>
                <label htmlFor="contact-subject" className="block text-[10px] font-bold text-[#0F4C81] uppercase tracking-widest mb-2">Asunto</label>
                <select id="contact-subject" name="subject" defaultValue="Consulta General" disabled={sending} className="w-full bg-white border border-gray-200 p-4 text-gray-900 focus:border-[#0F4C81] focus:ring-1 focus:ring-[#0F4C81] outline-none transition-all font-medium rounded-lg shadow-sm cursor-pointer disabled:opacity-60">
                  <option>Consulta General</option>
                  <option>Cotización de Evento</option>
                  <option>Reserva de Habitación</option>
                  <option>Reclamo</option>
                </select>
              </div>

              <div>
                <label htmlFor="contact-message" className="block text-[10px] font-bold text-[#0F4C81] uppercase tracking-widest mb-2">Mensaje</label>
                <textarea id="contact-message" name="message" rows={5} required minLength={10} maxLength={5000} placeholder="Cuéntanos sobre tu evento..." disabled={sending} className="w-full bg-white border border-gray-200 p-4 text-gray-900 focus:border-[#0F4C81] focus:ring-1 focus:ring-[#0F4C81] outline-none transition-all font-medium rounded-lg shadow-sm resize-none disabled:opacity-60"></textarea>
              </div>

              {feedback && (
                <div
                  role="status"
                  aria-live="polite"
                  className={`flex items-start gap-3 rounded-lg border p-4 text-sm font-medium ${
                    feedback.type === "success"
                      ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                      : "border-red-200 bg-red-50 text-red-700"
                  }`}
                >
                  {feedback.type === "success" ? (
                    <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5 text-emerald-600" />
                  ) : (
                    <AlertCircle className="w-5 h-5 shrink-0 mt-0.5 text-red-500" />
                  )}
                  <div>
                    <p className="leading-relaxed">{feedback.message}</p>
                    {feedback.type === "error" && (
                      <a
                        href={WHATSAPP_CONTACT_URL}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="mt-2 inline-flex items-center gap-1.5 text-xs font-black uppercase tracking-wider text-[#128C4A] hover:text-[#25D366] transition-colors"
                      >
                        <MessageCircle className="w-4 h-4" /> Escríbenos por WhatsApp
                      </a>
                    )}
                  </div>
                </div>
              )}

              <button type="submit" disabled={sending} className="w-full bg-[#0F4C81] hover:bg-[#C5A059] text-white font-bold py-4 text-xs uppercase tracking-widest transition-all flex items-center justify-center gap-2 shadow-lg rounded-lg hover:-translate-y-0.5 disabled:cursor-not-allowed disabled:opacity-70 disabled:hover:translate-y-0">
                {sending ? (
                  <>
                    Enviando... <Loader2 className="w-4 h-4 animate-spin" />
                  </>
                ) : (
                  <>
                    Enviar Mensaje <Send className="w-4 h-4" />
                  </>
                )}
              </button>
            </form>
          </div>

        </div>
      </section>

      <PublicFooter />

    </main>
  );
}