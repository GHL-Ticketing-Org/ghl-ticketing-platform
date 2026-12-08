// app/acceso/AccesoView.tsx
"use client";

import Link from "next/link";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import { useCallback, useEffect, useState } from "react";
import { motion } from "framer-motion";
import { toast } from "sonner";
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  CheckCircle2,
  Lock,
  QrCode,
  ShieldCheck,
  Sparkles,
  Ticket,
  Users,
  Loader2,
} from "lucide-react";

const PANEL_BY_ROLE: Record<string, string> = {
  SUPERADMIN: "/admin",
  COORDINATOR: "/coordinador",
  SCANNER: "/scanner",
  WAITER: "/mozos",
  CONSUMER: "/mi-cuenta",
};

const CLIENT_BENEFITS = [
  {
    icon: QrCode,
    text: "Tus entradas con código QR, siempre a mano desde el celular.",
  },
  {
    icon: Lock,
    text: "Tu cuenta se crea automáticamente al realizar tu compra.",
  },
  {
    icon: CheckCircle2,
    text: "Historial de pagos, comprobantes y vouchers de consumo.",
  },
];

const STAFF_BENEFITS = [
  {
    icon: Users,
    text: "Paneles para superadmin, coordinadores, scanners y mozos.",
  },
  {
    icon: QrCode,
    text: "Escaneo y validación de tickets en puerta en tiempo real.",
  },
  {
    icon: Building2,
    text: "Validación de pagos, reportes de gerencia y auditoría.",
  },
];

export default function AccesoView() {
  const router = useRouter();
  const { data: session, status } = useSession();
  const [crossRoleError, setCrossRoleError] = useState<string | null>(null);

  // Sesión activa: no se muestran las tarjetas, se va directo al panel.
  useEffect(() => {
    if (status !== "authenticated") return;
    const role = (session?.user as { role?: string } | undefined)?.role;
    router.replace(PANEL_BY_ROLE[role ?? ""] ?? "/mi-cuenta");
  }, [router, session, status]);

  const handlePortalClick = useCallback(
    (portal: "client" | "staff") => (event: React.MouseEvent<HTMLAnchorElement>) => {
      const role = (session?.user as { role?: string } | undefined)?.role;
      if (!role) return; // Sin sesión: el login validará el rol después.

      const isConsumerRole = role === "CONSUMER";
      const wrongPortal =
        (portal === "client" && !isConsumerRole) ||
        (portal === "staff" && isConsumerRole);

      if (!wrongPortal) return;

      event.preventDefault();
      const message = `Tu cuenta es de ${
        isConsumerRole ? "Cliente" : "Staff"
      }. Usa el portal correcto.`;
      setCrossRoleError(message);
      toast.error(message, {
        description: "Te estamos redirigiendo a tu panel correspondiente.",
        duration: 4000,
      });

      window.setTimeout(() => {
        router.replace(PANEL_BY_ROLE[role] ?? "/");
      }, 1800);
    },
    [router, session]
  );

  // Mientras se resuelve la sesión, o si ya está autenticado (redirigiendo),
  // no se muestran las tarjetas de selección de portal.
  if (status === "loading" || status === "authenticated") {
    return (
      <div className="relative flex min-h-screen items-center justify-center overflow-hidden bg-[#F4F6F8] font-sans">
        <div className="absolute left-[-10%] top-[-10%] h-[40vw] w-[40vw] rounded-full bg-[#0F4C81] opacity-20 blur-[120px] pointer-events-none" />
        <div className="absolute bottom-[-10%] right-[-10%] h-[30vw] w-[30vw] rounded-full bg-[#C5A059] opacity-20 blur-[120px] pointer-events-none" />
        <div className="relative z-10 flex flex-col items-center gap-3 text-center">
          <Loader2 className="h-8 w-8 animate-spin text-[#0F4C81]" />
          <p className="text-[11px] font-bold uppercase tracking-widest text-slate-500">
            {status === "authenticated"
              ? "Redirigiendo a tu panel..."
              : "Verificando sesión..."}
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="relative min-h-screen bg-[#F4F6F8] overflow-hidden flex items-center justify-center font-sans">
      {/* ESFERAS DE LUZ */}
      <div className="absolute top-[-10%] left-[-10%] w-[40vw] h-[40vw] bg-[#0F4C81] rounded-full blur-[120px] opacity-20 pointer-events-none"></div>
      <div className="absolute bottom-[-10%] right-[-10%] w-[30vw] h-[30vw] bg-[#C5A059] rounded-full blur-[120px] opacity-20 pointer-events-none"></div>

      <div className="relative z-10 flex min-h-screen w-full flex-col">
      {/* BARRA SUPERIOR */}
      <header className="relative z-10 border-b border-white/40 bg-white/60 backdrop-blur-xl">
        <div className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between px-4 sm:px-6">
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

          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-gray-600 transition-colors hover:text-[#0F4C81]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Volver a la cartelera</span>
          </Link>
        </div>
      </header>

      {/* CONTENIDO */}
      <main className="relative z-10 flex flex-1 flex-col justify-center px-4 py-10 sm:px-6 sm:py-14">
        <div className="mx-auto w-full max-w-5xl">
          {crossRoleError && (
            <div className="mx-auto mb-6 max-w-2xl rounded-xl border border-red-300 bg-red-50 p-4 text-center text-sm font-bold text-red-600 shadow-sm">
              {crossRoleError}
            </div>
          )}
          {/* HERO */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, ease: "easeOut" }}
            className="mx-auto mb-9 max-w-2xl text-center sm:mb-12"
          >
            <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-white/50 bg-white/70 px-3.5 py-1 text-[10px] font-bold uppercase tracking-[0.18em] text-[#0F4C81] shadow-[0_8px_24px_-16px_rgba(10,31,46,0.35)] backdrop-blur-xl">
              <Sparkles className="h-3 w-3 text-[#C5A059]" />
              Hotel GHL Lago Titicaca
            </div>

            <h1 className="font-display text-4xl uppercase leading-[0.95] tracking-[0.02em] text-[#0A1F2E] sm:text-5xl md:text-6xl">
              Elige cómo ingresar
            </h1>

            <div className="mt-4 flex items-center justify-center gap-2" aria-hidden="true">
              <span className="h-px w-9 bg-[#C5A059]/60" />
              <span className="h-1 w-1 rounded-full bg-[#C5A059]" />
              <span className="h-px w-9 bg-[#C5A059]/60" />
            </div>

            <p className="mx-auto mt-4 max-w-xl text-sm leading-relaxed text-gray-600 sm:text-base">
              Un mismo portal, dos experiencias: gestiona tus entradas como cliente
              o entra al panel operativo del evento.
            </p>
          </motion.div>

          {/* TARJETAS */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.4 }}
            className="mx-auto grid w-full max-w-4xl grid-cols-1 gap-5 sm:gap-6 md:grid-cols-2"
          >
            {/* CLIENTE */}
            <motion.article
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6, ease: "easeOut" }}
              whileHover={{ y: -8, transition: { type: "spring", stiffness: 300, damping: 24 } }}
              className="group relative z-10 mx-auto flex w-full max-w-md flex-col overflow-hidden rounded-3xl border border-white/60 bg-white/60 p-8 shadow-[0_8px_30px_rgb(0,0,0,0.08)] backdrop-blur-2xl transition-shadow duration-300 hover:border-[#0F4C81]/25 hover:shadow-[0_32px_70px_-28px_rgba(15,76,129,0.45)]"
            >
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -right-16 -top-16 h-44 w-44 rounded-full bg-[#0F4C81]/10 blur-2xl transition-transform duration-500 group-hover:scale-125"
              />

              <div className="relative">
                <div className="mb-5 grid h-12 w-12 place-items-center rounded-2xl bg-[#0F4C81]/10 text-[#0F4C81] ring-1 ring-[#0F4C81]/15">
                  <Ticket className="h-6 w-6" />
                </div>

                <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#0F4C81]">
                  Portal de compradores
                </p>
                <h2 className="mt-1.5 font-display text-3xl uppercase leading-none tracking-wide text-[#0A1F2E]">
                  Ingresar como Cliente
                </h2>

                <p className="mt-3 text-[13.5px] leading-relaxed text-gray-600">
                  Accede para ver tus entradas con código QR, vouchers de consumo y
                  el historial completo de tus compras.
                </p>

                <ul className="mt-5 space-y-2.5 border-t border-white/80 pt-5">
                  {CLIENT_BENEFITS.map(({ icon: Icon, text }) => (
                    <li key={text} className="flex items-start gap-2.5">
                      <Icon className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#0F4C81]" />
                      <span className="text-[12.5px] leading-relaxed text-gray-600">
                        {text}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="relative mt-auto pt-7">
                <Link
                  href="/login?callbackUrl=/mi-cuenta"
                  onClick={handlePortalClick("client")}
                  className="flex w-full items-center justify-center gap-2 py-4 rounded-xl font-bold text-white transition-all duration-300 bg-[#0F4C81] hover:bg-[#C5A059] hover:shadow-lg shadow-[#0F4C81]/30 px-6 text-center text-[11px] uppercase tracking-[0.14em] active:scale-[0.99]"
                >
                  <span>Ingresar como Cliente</span>
                  <ArrowRight className="h-4 w-4" />
                </Link>
                <p className="mt-3 text-center text-[11px] text-gray-600">
                  Válido para cuentas con rol cliente (Consumer).
                </p>
              </div>
            </motion.article>

            {/* STAFF */}
            <motion.article
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6, ease: "easeOut", delay: 0.12 }}
              whileHover={{ y: -8, transition: { type: "spring", stiffness: 300, damping: 24 } }}
              className="group relative z-10 mx-auto flex w-full max-w-md flex-col overflow-hidden rounded-3xl border border-white/60 bg-white/60 p-8 shadow-[0_8px_30px_rgb(0,0,0,0.08)] backdrop-blur-2xl transition-shadow duration-300 hover:border-[#C5A059]/40 hover:shadow-[0_32px_70px_-28px_rgba(197,160,89,0.55)]"
            >
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 top-0 h-1 bg-[linear-gradient(90deg,#C5A059,#F2DFAE,#C5A059)]"
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -right-16 -top-16 h-44 w-44 rounded-full bg-[#C5A059]/15 blur-2xl transition-transform duration-500 group-hover:scale-125"
              />

              <div className="relative">
                <div className="mb-5 grid h-12 w-12 place-items-center rounded-2xl bg-[#C5A059]/15 text-[#A9822F] ring-1 ring-[#C5A059]/25">
                  <ShieldCheck className="h-6 w-6" />
                </div>

                <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#A9822F]">
                  Personal autorizado
                </p>
                <h2 className="mt-1.5 font-display text-3xl uppercase leading-none tracking-wide text-[#0A1F2E]">
                  Ingresar como Staff
                </h2>

                <p className="mt-3 text-[13.5px] leading-relaxed text-gray-600">
                  Acceso exclusivo para coordinadores de eventos, personal de escaneo
                  en puerta, mozos de estación y administración contable.
                </p>

                <ul className="mt-5 space-y-2.5 border-t border-white/80 pt-5">
                  {STAFF_BENEFITS.map(({ icon: Icon, text }) => (
                    <li key={text} className="flex items-start gap-2.5">
                      <Icon className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#A9822F]" />
                      <span className="text-[12.5px] leading-relaxed text-gray-600">
                        {text}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="relative mt-auto pt-7">
                <Link
                  href="/login?callbackUrl=/admin"
                  onClick={handlePortalClick("staff")}
                  className="flex w-full items-center justify-center gap-2 py-4 rounded-xl font-bold text-white transition-all duration-300 bg-[#0A1F2E] hover:bg-[#0F4C81] hover:shadow-lg shadow-[#0A1F2E]/30 px-6 text-center text-[11px] uppercase tracking-[0.14em] active:scale-[0.99]"
                >
                  <span>Ingresar como Staff</span>
                  <ArrowRight className="h-4 w-4 text-[#E8CE93]" />
                </Link>
                <p className="mt-3 text-center text-[11px] text-gray-600">
                  Requiere usuario y contraseña asignados por la Gerencia.
                </p>
              </div>
            </motion.article>
          </motion.div>

          {/* AYUDA */}
          <p className="mx-auto mt-9 max-w-xl text-center text-[12px] leading-relaxed text-gray-600">
            ¿Problemas para acceder a tus entradas? Escríbenos a nuestro{" "}
            <Link
              href="/contacto"
              className="font-semibold text-[#0F4C81] underline underline-offset-2 hover:text-[#C5A059]"
            >
              canal de atención
            </Link>{" "}
            o revisa tu correo para activar tu cuenta.
          </p>
        </div>
      </main>

      {/* FOOTER */}
      <footer className="relative z-10 border-t border-white/40 bg-white/60 py-5 backdrop-blur-xl">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-2 px-4 text-[11px] text-gray-600 sm:flex-row sm:px-6">
          <p>Hotel GHL Lago Titicaca — Sistema Oficial de Ticketing y Reservas</p>
          <p className="text-[10px] uppercase tracking-wider text-gray-600">
            Plataforma segura con cifrado de datos
          </p>
        </div>
      </footer>
      </div>
    </div>
  );
}
