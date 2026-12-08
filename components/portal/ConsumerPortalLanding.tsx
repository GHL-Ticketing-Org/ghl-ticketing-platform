// components/portal/ConsumerPortalLanding.tsx
import Link from "next/link";
import Image from "next/image";
import {
  ArrowLeft,
  CalendarCheck,
  QrCode,
  ShieldCheck,
  Sparkles,
  Ticket,
} from "lucide-react";
import ConsumerAuthPanel from "./ConsumerAuthPanel";

const BENEFITS = [
  {
    icon: Ticket,
    title: "Todo tu historial",
    description: "Cada compra con tu correo aparece aquí, incluso las de hace meses.",
  },
  {
    icon: QrCode,
    title: "Tus QR siempre disponibles",
    description: "Abre o descarga tus entradas desde el celular cuando las necesites.",
  },
  {
    icon: CalendarCheck,
    title: "Estado en tiempo real",
    description: "Consulta si tu pago está pendiente, confirmado o si tu ticket ya fue usado.",
  },
];

export default function ConsumerPortalLanding() {
  return (
    <div className="portal-theme min-h-screen bg-[#F4F6F8] font-sans text-[#0A1F2E]">
      <header className="border-b border-[#E2E8F0] bg-white">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <Link href="/" className="group flex items-center gap-2">
            <span className="relative block h-9 w-9 shrink-0">
              <Image
                src="/images/Logo-final.png"
                alt="Hotel Lago Titicaca"
                fill
                sizes="36px"
                className="object-contain"
              />
            </span>
            <span className="text-[9px] font-black uppercase leading-tight tracking-[0.16em] text-[#0F4C81] transition-colors group-hover:text-[#C5A059]">
              Hotel Lago<br />Titicaca
            </span>
          </Link>
          <div className="flex items-center gap-3">
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-500 hover:text-[#0F4C81]"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Cartelera
            </Link>
            <span className="h-5 w-px bg-[#E2E8F0]" />
            <Link
              href="/login"
              className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 hover:text-[#0F4C81]"
            >
              Acceso staff
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto grid max-w-6xl gap-8 px-4 py-8 sm:px-6 lg:grid-cols-[1.05fr_0.95fr] lg:items-center lg:py-14">
        <section>
          <div className="inline-flex items-center gap-2 rounded-full border border-[#0F4C81]/15 bg-[#0F4C81]/[0.06] px-3 py-1 text-[10px] font-bold uppercase tracking-[0.16em] text-[#0F4C81]">
            <Sparkles className="h-3 w-3" />
            Portal del cliente
          </div>

          <h1 className="mt-4 text-4xl font-extrabold leading-[1.05] tracking-tight text-[#0A1F2E] sm:text-5xl">
            Tus tickets,
            <br />
            siempre a mano.
          </h1>
          <p className="mt-4 max-w-lg text-sm leading-relaxed text-slate-500 sm:text-base">
            Ingresa con tu correo para ver todas tus compras, abrir tus códigos QR
            y revisar el estado de cada entrada. Si compraste como invitado,
            también puedes consultar una orden puntual.
          </p>

          <ul className="mt-7 space-y-4">
            {BENEFITS.map((benefit) => {
              const Icon = benefit.icon;
              return (
                <li key={benefit.title} className="flex items-start gap-3">
                  <span className="mt-0.5 grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-white text-[#0F4C81] shadow-[0_1px_2px_rgba(11,25,56,0.06)] ring-1 ring-[#E2E8F0]">
                    <Icon className="h-4 w-4" />
                  </span>
                  <div>
                    <p className="text-[13px] font-bold text-[#0A1F2E]">{benefit.title}</p>
                    <p className="text-[12px] leading-relaxed text-slate-500">
                      {benefit.description}
                    </p>
                  </div>
                </li>
              );
            })}
          </ul>

          <div className="mt-7 flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-[11px] leading-relaxed text-emerald-800">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
            <span>
              Tu cuenta se crea automáticamente al comprar. Actívala con el mismo
              correo y tus tickets anteriores aparecerán en tu historial.
            </span>
          </div>
        </section>

        <section className="lg:pl-4">
          <ConsumerAuthPanel />
        </section>
      </main>

      <footer className="border-t border-[#E2E8F0] bg-white py-5">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-2 px-4 text-[11px] text-slate-400 sm:flex-row sm:px-6">
          <p>Hotel GHL Lago Titicaca — Sistema de Ticketing</p>
          <Link href="/contacto" className="font-semibold text-[#0F4C81] hover:underline">
            ¿Necesitas ayuda?
          </Link>
        </div>
      </footer>
    </div>
  );
}
