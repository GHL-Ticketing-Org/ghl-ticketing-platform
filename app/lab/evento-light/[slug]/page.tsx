// app/lab/evento-light/[slug]/page.tsx
import { prisma } from "@/lib/prisma";
import { formatPrice } from "@/lib/utils";
import Image from "next/image";
import { notFound } from "next/navigation";
import CheckoutModal from "@/components/ticketing/CheckoutModal";
import { Calendar, MapPin, ShieldCheck, Heart } from "lucide-react";
import Link from "next/link";

export default async function EventLightPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;

  const event = await prisma.event.findUnique({
    where: { slug },
    include: {
      zones: { where: { isActive: true }, orderBy: { order: "asc" } },
      products: { include: { catalogItem: true } },
      venue: true,
    },
  });

  if (!event || event.status === "DRAFT") {
    notFound();
  }

  const zones = event.zones || [];
  const products = (event.products || []).map((p: any) => ({
    id: p.id,
    name: p.catalogItem.name,
    price: Number(p.customPrice || p.catalogItem.basePrice),
    stock: p.stock || 100,
    type: p.catalogItem.category,
  }));
  const heroImage = event.posterImage || event.coverImage || "/images/poster-prueba.jpg";
  const venueName = event.venue?.name || "GHL Lago Titicaca";

  return (
    <main className="min-h-screen bg-[#F4F6F8] text-gray-900 pb-20 overflow-x-hidden">
      {/* HEADER FLOTANTE CLARO */}
      <header className="fixed top-0 w-full z-50 bg-white/90 backdrop-blur-md border-b border-gray-200 py-4">
        <div className="max-w-7xl mx-auto px-6 flex items-center justify-between">
          <Link href="/" className="flex items-center gap-2">
            <span className="text-2xl font-display tracking-widest text-gray-900">GHL</span>
            <span className="text-sm font-bold text-[#1E5F74] tracking-widest uppercase mt-1">Titicaca</span>
          </Link>
          
          <nav className="hidden md:flex gap-8 text-xs font-bold text-gray-600 uppercase tracking-widest">
            <Link href="/eventos" className="hover:text-[#1E5F74] transition-colors">Eventos</Link>
            <Link href="/nosotros" className="hover:text-[#1E5F74] transition-colors">Nosotros</Link>
            <Link href="/contacto" className="hover:text-[#1E5F74] transition-colors">Contacto</Link>
          </nav>
        </div>
      </header>

      {/* 1. HERO CON FOTO DEL EVENTO */}
      <section className="relative w-full h-[60vh] min-h-[450px] flex items-center justify-center overflow-hidden pt-20">
        <Image 
          src={heroImage} 
          alt={event.title} 
          fill 
          priority
          sizes="100vw"
          className="object-cover object-center" 
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#F4F6F8] via-black/40 to-black/60" />

        <div className="relative z-10 text-center px-6 max-w-4xl mx-auto mt-12">
          <span className="inline-block bg-[#D4AF37] text-black text-[10px] font-black uppercase tracking-widest px-4 py-1 rounded-full mb-4 shadow-md">
            {event.type}
          </span>
          <h1 className="text-4xl md:text-6xl font-display font-black text-white uppercase tracking-tight drop-shadow-lg mb-4">
            {event.title}
          </h1>
          <div className="flex flex-wrap items-center justify-center gap-4 text-sm font-bold text-gray-200">
            <div className="flex items-center gap-2 bg-black/50 px-4 py-2 rounded-full backdrop-blur-md border border-white/10">
              <Calendar className="w-5 h-5 text-[#D4AF37]" />
              {new Date(event.startsAt).toLocaleDateString("es-PE", { timeZone: "America/Lima", weekday: "long", day: "numeric", month: "long", year: "numeric" }).toUpperCase()}
            </div>
            <div className="flex items-center gap-2 bg-black/50 px-4 py-2 rounded-full backdrop-blur-md border border-white/10">
              <MapPin className="w-5 h-5 text-[#D4AF37]" />
              {venueName.toUpperCase()}
            </div>
          </div>
        </div>
      </section>

      {/* 2. SECCIÓN DE PRECIOS */}
      <section className="relative z-30 max-w-5xl mx-auto px-6 -mt-8">
        <div className="bg-white border border-gray-200 rounded-2xl overflow-hidden shadow-2xl">
          <div className="p-6 md:p-8">
            <h2 className="text-2xl font-display font-bold text-gray-900 mb-6 flex items-center gap-3">
              <span className="w-2 h-6 bg-[#1E5F74] rounded-full"></span> SELECCIONA TU ZONA
            </h2>
            <div className="space-y-3 mb-8">
              {zones.map((zone: any) => {
                const available = Math.max((zone.capacity || 0) - (zone.soldCount || 0), 0);
                return (
                  <div key={zone.id} className="flex justify-between items-center bg-gray-50 border border-gray-100 p-4 rounded-xl hover:border-[#1E5F74]/50 transition-colors">
                    <div>
                      <p className="font-display text-xl font-bold text-gray-900 tracking-wide">{zone.name}</p>
                      <p className="text-xs text-gray-500 font-bold uppercase tracking-widest mt-1">{available > 0 ? `${available} entradas disponibles` : "Agotado"}</p>
                    </div>
                    <div className="text-right"><p className="text-2xl font-display font-bold text-[#1E5F74]">{formatPrice(Number(zone.price))}</p></div>
                  </div>
                );
              })}
            </div>
            <div className="w-full">
               <CheckoutModal 
                 eventId={event.id} 
                 allowFullPayment={event.allowFullPayment}
                 allowCustomPayment={event.allowCustomPayment}
                 minCustomPaymentPercent={event.minCustomPaymentPercent}
                 allowSplitPayment={event.allowSplitPayment}
                 zones={zones.map((z: any) => ({ id: z.id, name: z.name, price: Number(z.price), capacity: z.capacity || 0, soldCount: z.soldCount || 0 }))} 
                 products={products} 
                 whatsappNumber={process.env.NEXT_PUBLIC_WHATSAPP_EJECUTIVO} 
               />
            </div>
            <div className="mt-6 flex items-center justify-center gap-2 text-xs text-gray-500 font-bold uppercase tracking-wider">
              <ShieldCheck className="w-4 h-4 text-green-500" /> Compra 100% Segura vía WhatsApp
            </div>
          </div>
        </div>
      </section>
    </main>
  );
}
