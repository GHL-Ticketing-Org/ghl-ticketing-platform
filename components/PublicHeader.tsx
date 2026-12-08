// components/PublicHeader.tsx
// ============================================================
// HEADER ÚNICO DEL SITIO PÚBLICO
// Todas las páginas (Home, Eventos, Nosotros, Contacto, Legal,
// Galería) usan este mismo componente: mismo logo, navegación,
// contraste y comportamiento responsive.
// ============================================================

"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname, useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import { ArrowRight, Search, Star, User, X } from "lucide-react";
import { PUBLIC_WHATSAPP } from "@/lib/contact";

type HeaderTheme = "auto" | "light" | "dark";

interface PublicHeaderProps {
  /** Texto de la barra superior de urgencia. Si se omite, no se muestra. */
  fomoText?: string | null;
  /**
   * auto  → transparente sobre el hero y cápsula blanca al hacer scroll.
   * light → barra blanca fija (páginas de fondo claro).
   * dark  → cristal oscuro fijo (páginas oscuras).
   */
  theme?: HeaderTheme;
}

const NAV_LINKS = [
  { href: "/eventos", label: "Eventos" },
  { href: "/nosotros", label: "Nosotros" },
  { href: "/contacto", label: "Contacto" },
];

/**
 * Lockup tipográfico de la marca con la fuente sans principal del
 * proyecto (Inter) en peso bold: "HOTEL LAGO" en azul marino y
 * "TITICACA" en el dorado de la marca, con tracking cerrado.
 *
 * `onDark` se usa cuando el header está sobre la foto del hero (texto
 * claro); sin él, el texto es azul marino sobre fondo blanco.
 * El hover lo controla el `group` del <Link> que lo envuelve.
 */
function LogoLockup({ onDark }: { onDark: boolean }) {
  return (
    <span
      className={`flex flex-col items-start leading-none ${
        onDark ? "drop-shadow-md" : ""
      }`}
    >
      <span
        className={`font-sans text-xs font-bold uppercase leading-none tracking-tight transition-colors duration-300 sm:text-sm ${
          onDark
            ? "text-white/90 group-hover:text-white"
            : "text-[#0B1938] group-hover:text-[#0F4C81]"
        }`}
      >
        Hotel Lago
      </span>
      <span
        className={`mt-0.5 font-sans text-base font-bold uppercase leading-none tracking-tight transition-colors duration-300 sm:text-lg ${
          onDark
            ? "text-[#C5A059] group-hover:text-[#E8CE96]"
            : "text-[#C5A059] group-hover:text-[#A8842F]"
        }`}
      >
        Titicaca
      </span>
    </span>
  );
}

export default function PublicHeader({
  fomoText,
  theme = "auto",
}: PublicHeaderProps) {
  const pathname = usePathname();
  const router = useRouter();
  const { data: session } = useSession();
  const isLogged = Boolean(session?.user);
  const targetHref = isLogged ? "/mi-cuenta" : "/acceso";
  const buttonLabel = isLogged ? "Mi Cuenta" : "Acceso";

  // Precarga de las rutas principales con next/navigation: al tocar un
  // enlace la navegación se siente instantánea en móvil.
  useEffect(() => {
    const timer = window.setTimeout(() => {
      // También el Home: el logo es la vuelta más frecuente y así la
      // View Transition arranca con el payload ya listo.
      router.prefetch("/");
      NAV_LINKS.forEach((item) => router.prefetch(item.href));
      router.prefetch(targetHref);
    }, 200);

    return () => window.clearTimeout(timer);
  }, [router, targetHref]);

  const [scrolled, setScrolled] = useState(false);
  const [isMenuOpen, setIsMenuOpen] = useState(false);

  useEffect(() => {
    let frame = 0;
    const update = () => {
      frame = 0;
      setScrolled(window.scrollY > 8);
    };
    const handleScroll = () => {
      // Un solo cálculo por frame: elimina el retraso y el salto al scrollear.
      if (frame === 0) frame = window.requestAnimationFrame(update);
    };
    update();
    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", handleScroll);
      if (frame) window.cancelAnimationFrame(frame);
    };
  }, []);

  useEffect(() => {
    if (isMenuOpen) {
      document.body.style.overflow = "hidden";
      document.body.style.touchAction = "none";
    } else {
      document.body.style.overflow = "";
      document.body.style.touchAction = "";
    }
    return () => {
      document.body.style.overflow = "";
      document.body.style.touchAction = "";
    };
  }, [isMenuOpen]);

  useEffect(() => {
    setIsMenuOpen(false);
  }, [pathname]);

  // Arriba del hero usamos un fondo oscuro semi-transparente para que las
  // letras blancas se lean sobre cualquier imagen. Al hacer scroll pasa a
  // blanco sólido. Las páginas claras (theme="light") son blancas siempre.
  const solid = theme === "light" || scrolled;

  const linkClass = (href: string) => {
    const active = pathname === href || pathname.startsWith(`${href}/`);
    if (solid) {
      return active
        ? "text-[#C5A059]"
        : "text-[#0F4C81] hover:text-[#C5A059]";
    }
    return active
      ? "text-[#C5A059]"
      : "text-white hover:text-[#C5A059]";
  };

  const accountClass = solid
    ? isLogged
      ? "bg-[#C5A059] text-[#0A1F2E] hover:bg-[#0F4C81] hover:text-white"
      : "bg-[#0F4C81] text-white hover:bg-[#C5A059]"
    : isLogged
    ? "bg-[#C5A059] text-[#0A1F2E] hover:bg-white"
    : "bg-white text-[#0F4C81] hover:bg-[#C5A059] hover:text-white";

  return (
    <>
      {/* Chrome persistente: se captura aparte de la página para que la
          transición de ruta no lo desplace ni lo deje "congelado".
          La clase ghl-site-header le asigna view-transition-name vía
          CSS (app/globals.css), sin estilos inline. */}
      <header className="ghl-site-header fixed top-0 left-0 z-50 flex w-full flex-col pointer-events-none">
        {fomoText ? (
          <div className="pointer-events-auto relative z-20 flex w-full items-center justify-center overflow-hidden bg-[#C5A059] py-1.5 text-center text-[10px] font-bold uppercase tracking-widest text-[#0A1F2E] shadow-md md:py-2 md:text-xs">
            <span className="hidden md:block">{fomoText}</span>
            <div className="flex w-max animate-scroll-marquee md:hidden">
              {[0, 1, 2].map((index) => (
                <span key={index} className="whitespace-nowrap px-4">
                  {fomoText}
                </span>
              ))}
            </div>
          </div>
        ) : null}

        <div
          className={`pointer-events-auto w-full transition-all duration-300 ease-in-out ${
            solid && theme === "auto"
              ? "px-3 pt-2 md:px-6 md:pt-4"
              : "px-0 pt-0"
          }`}
        >
          <div
            className={`relative mx-auto flex items-center justify-between gap-2 overflow-hidden transition-colors duration-500 ease-in-out md:gap-4 ${
              solid
                ? theme === "auto"
                  ? "max-w-7xl rounded-full border border-white/60 px-4 py-2 shadow-[0_8px_30px_rgb(0,0,0,0.08)] md:px-8 md:py-3"
                  : "w-full border-b border-gray-200 px-4 py-3 shadow-sm md:px-8"
                : "w-full border-b border-white/10 px-4 py-3 md:px-8 md:py-4"
            }`}
          >
            {/* Capas de fondo: degradado oscuro arriba y blanco al hacer scroll */}
            <div
              aria-hidden
              className={`pointer-events-none absolute inset-0 bg-gradient-to-b from-black/60 to-transparent transition-opacity duration-500 ease-in-out ${
                solid ? "opacity-0" : "opacity-100"
              }`}
            />
            <div
              aria-hidden
              className={`pointer-events-none absolute inset-0 bg-white transition-opacity duration-500 ease-in-out ${
                solid ? "opacity-100" : "opacity-0"
              }`}
            />

            {/* LOGO (imagen) + NOMBRE DEL HOTEL */}
            <Link
              href="/"
              aria-label="Ir al inicio"
              className="group relative z-10 flex shrink-0 items-center gap-2.5 md:gap-3"
            >
              <span className="relative block h-14 w-14 shrink-0">
                <Image
                  src="/images/Logo-final.png"
                  alt="Logo Hotel Lago Titicaca"
                  fill
                  priority
                  sizes="56px"
                  className="object-contain drop-shadow-sm transition-transform duration-300 group-hover:scale-105"
                />
              </span>
              <LogoLockup onDark={!solid} />
            </Link>

            {/* BUSCADOR (desktop) */}
            <div
              className={`relative z-10 mx-2 hidden max-w-[180px] flex-1 items-center rounded-full border px-3 py-1.5 transition-all duration-300 ease-in-out md:flex lg:mx-8 lg:max-w-md lg:px-4 lg:py-2 ${
                solid
                  ? "border-gray-200 bg-white shadow-inner"
                  : "border-white/20 bg-black/30 backdrop-blur-md"
              }`}
            >
              <Search
                className={`mr-2 h-4 w-4 shrink-0 ${
                  solid ? "text-[#0F4C81]" : "text-white"
                }`}
              />
              <input
                type="search"
                aria-label="Buscar evento"
                placeholder="Buscar evento..."
                className={`w-full border-none bg-transparent text-xs outline-none lg:text-sm ${
                  solid
                    ? "text-gray-900 placeholder-gray-500"
                    : "text-white placeholder-gray-300"
                }`}
              />
            </div>

            {/* NAVEGACIÓN (desktop) */}
            <nav className="relative z-10 hidden shrink-0 items-center gap-3 md:flex lg:gap-4">
              {NAV_LINKS.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  prefetch
                  aria-current={pathname === item.href ? "page" : undefined}
                  className={`rounded-full border px-5 py-2 font-[family-name:var(--font-jakarta)] text-sm font-medium tracking-wide transition-all duration-300 lg:text-[15px] ${
                    solid
                      ? "border-black/10 bg-black/[0.04] hover:bg-black/[0.08]"
                      : "border-white/10 bg-black/20 backdrop-blur-md hover:bg-white/10"
                  } ${linkClass(item.href)}`}
                >
                  {item.label}
                </Link>
              ))}

              <Link
                href={targetHref}
                prefetch
                className={`flex items-center gap-1.5 rounded-full px-4 py-2 font-[family-name:var(--font-jakarta)] text-sm font-medium tracking-wide shadow-md transition-all duration-300 lg:gap-2 lg:px-5 lg:py-2.5 lg:text-[15px] ${accountClass}`}
              >
                {isLogged ? (
                  <User className="h-3 w-3 lg:h-4 lg:w-4" />
                ) : (
                  <Star className="h-3 w-3 lg:h-4 lg:w-4" />
                )}
                <span>{buttonLabel}</span>
              </Link>
            </nav>

            {/* ACCIONES MÓVIL */}
            <div className="relative z-10 flex shrink-0 items-center gap-2 md:hidden">
              <Link
                href={targetHref}
                prefetch
                className={`flex items-center gap-1 rounded-full px-3 py-1.5 font-[family-name:var(--font-jakarta)] text-sm font-medium tracking-wide shadow-md transition-all duration-300 ${accountClass}`}
              >
                {isLogged ? (
                  <User className="h-3 w-3" />
                ) : (
                  <Star className="h-3 w-3" />
                )}
                <span>{buttonLabel}</span>
              </Link>
              <button
                type="button"
                onClick={() => setIsMenuOpen(true)}
                aria-label="Abrir menú"
                aria-expanded={isMenuOpen}
                className={`rounded-full p-2 transition-colors ${
                  solid
                    ? "text-[#0F4C81] hover:bg-gray-100"
                    : "text-white hover:bg-white/20"
                }`}
              >
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  width="24"
                  height="24"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <line x1="4" x2="20" y1="12" y2="12" />
                  <line x1="4" x2="20" y1="6" y2="6" />
                  <line x1="4" x2="20" y1="18" y2="18" />
                </svg>
              </button>
            </div>
          </div>
        </div>
      </header>

      {/* DRAWER MÓVIL */}
      <div
        className={`fixed inset-0 z-[60] transition-opacity duration-300 md:hidden ${
          isMenuOpen
            ? "pointer-events-auto opacity-100"
            : "pointer-events-none opacity-0"
        }`}
        onClick={() => setIsMenuOpen(false)}
      >
        <div className="absolute inset-0 bg-[#0A1F2E]/80" />
        <div
          className={`absolute right-0 top-0 flex h-full w-full max-w-md flex-col bg-[#F4F6F8] shadow-2xl transition-transform duration-500 ease-out ${
            isMenuOpen ? "translate-x-0" : "translate-x-full"
          }`}
          onClick={(event) => event.stopPropagation()}
        >
          <div className="flex shrink-0 items-center justify-between border-b border-gray-200 bg-white px-6 py-4">
            <Link
              href="/"
              className="group flex items-center gap-2.5"
              onClick={() => setIsMenuOpen(false)}
            >
              <span className="relative block h-8 w-8 shrink-0">
                <Image
                  src="/images/Logo-final.png"
                  alt="Logo Hotel Lago Titicaca"
                  fill
                  sizes="32px"
                  className="object-contain"
                />
              </span>
              <LogoLockup onDark={false} />
            </Link>
            <button
              type="button"
              onClick={() => setIsMenuOpen(false)}
              aria-label="Cerrar menú"
              className="flex h-9 w-9 items-center justify-center rounded-full bg-gray-100 text-[#0A1F2E] transition-colors hover:bg-gray-200"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          <div className="hide-scrollbar min-h-0 flex-1 overflow-y-auto px-6 py-5">
            <div className="flex flex-col gap-6">
              <div className="flex items-center rounded-xl border border-gray-200 bg-white px-4 py-2.5 shadow-sm focus-within:border-[#0F4C81] focus-within:ring-1 focus-within:ring-[#0F4C81]">
                <Search className="mr-3 h-4 w-4 shrink-0 text-gray-400" />
                <input
                  type="search"
                  placeholder="Buscar evento..."
                  aria-label="Buscar evento"
                  className="w-full border-none bg-transparent text-sm text-[#0A1F2E] outline-none placeholder-gray-400"
                />
              </div>

              <nav className="flex flex-col gap-1">
                {[
                  ...NAV_LINKS,
                  { href: targetHref, label: buttonLabel },
                ].map((item) => (
                  <Link
                    key={item.href}
                    href={item.href}
                    prefetch
                    onClick={() => setIsMenuOpen(false)}
                    className="group flex items-center justify-between border-b border-gray-300 py-3"
                  >
                    <span className="font-[family-name:var(--font-jakarta)] text-2xl font-semibold tracking-tight text-[#0A1F2E] transition-colors group-hover:text-[#0F4C81]">
                      {item.label}
                    </span>
                    <ArrowRight className="h-5 w-5 text-gray-300 transition-all group-hover:translate-x-1 group-hover:text-[#0F4C81]" />
                  </Link>
                ))}
              </nav>
            </div>
          </div>

          <div className="flex shrink-0 flex-col gap-3 border-t border-gray-200 bg-white px-6 py-4">
            <div className="grid grid-cols-2 gap-3">
              <a
                href="https://www.instagram.com/ghl_lagotiticaca"
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-center rounded-xl border border-gray-300 bg-white py-2.5 text-[10px] font-black uppercase tracking-widest text-[#0A1F2E] shadow-sm transition-colors hover:border-[#0F4C81] hover:text-[#0F4C81]"
              >
                Instagram
              </a>
              <a
                href={`https://wa.me/${PUBLIC_WHATSAPP}`}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-center rounded-xl border border-gray-300 bg-white py-2.5 text-[10px] font-black uppercase tracking-widest text-[#0A1F2E] shadow-sm transition-colors hover:border-[#0F4C81] hover:text-[#0F4C81]"
              >
                WhatsApp
              </a>
            </div>
            <p className="text-center text-[9px] font-bold uppercase tracking-widest text-gray-400">
              © {new Date().getFullYear()} Hotel Lago Titicaca
            </p>
          </div>
        </div>
      </div>
    </>
  );
}
