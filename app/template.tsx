// app/template.tsx
// ============================================================
// TRANSICIÓN GLOBAL DE RUTAS — VIEW TRANSITIONS
//
// Un template se remonta en cada navegación (a diferencia del layout,
// que persiste), así que envolver aquí `children` en <ViewTransition>
// hace que TODAS las rutas participantes animen la salida de la
// página anterior y la entrada de la nueva.
//
// Los paneles operativos (admin, coordinador, scanner, mozos, lab)
// se renderizan sin animación: son herramientas de trabajo y la
// transición de 440 ms solo añadiría latencia percibida.
//
// El CSS (.page-fade) vive en app/globals.css y respeta
// prefers-reduced-motion.
// ============================================================

"use client";

import { useEffect, useState, ViewTransition } from "react";
import type { ReactNode } from "react";
import { usePathname } from "next/navigation";

// Prefijos de las rutas públicas que participan en la transición.
// Se comparan por segmento: "/eventos" cubre "/eventos/[slug]".
const PUBLIC_ROUTES = [
  "/",
  "/eventos",
  "/contacto",
  "/nosotros",
  "/galeria",
  "/mi-cuenta",
  "/mis-tickets",
  "/orden",
  "/ticket",
  "/legal",
  "/login",
  "/establecer-contrasena",
];

function isPublicRoute(pathname: string | null): boolean {
  if (!pathname) return true;

  return PUBLIC_ROUTES.some((route) =>
    route === "/"
      ? pathname === "/"
      : pathname === route || pathname.startsWith(`${route}/`)
  );
}

/**
 * La primera pintura del sitio no debe lanzar una View Transition:
 * el Preloader de marca ya está cubriendo la carga inicial. A partir
 * de la primera navegación, el wrapper se activa y todas las rutas
 * públicas animan con "page-fade".
 *
 * La bandera vive en el módulo (solo se escribe en el cliente dentro
 * de un efecto), así el HTML del servidor y la primera render del
 * cliente coinciden sin errores de hidratación.
 */
let hasMountedOnce = false;

export default function Template({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const [animate, setAnimate] = useState(hasMountedOnce);

  useEffect(() => {
    hasMountedOnce = true;
    setAnimate(true);
  }, []);

  // Failsafe de Chrome: la API de View Transitions puede dejar la capa de
  // snapshots activa si la transición se interrumpe (pestaña en segundo
  // plano, navegación cancelada, RSC lento). Esa capa se dibuja por encima
  // del documento y, hasta que termina, los clics no llegan al panel.
  // Safari no soporta la API, por eso allí nunca se bloquea.
  useEffect(() => {
    const doc = document as Document & {
      activeViewTransition?: { skipTransition?: () => void };
    };
    const transition = doc.activeViewTransition;
    if (!transition?.skipTransition) return;

    const id = window.setTimeout(() => {
      try {
        transition.skipTransition?.();
      } catch {
        // La transición ya terminó: nada que hacer.
      }
    }, 1500);

    return () => window.clearTimeout(id);
  }, [pathname]);

  // Carga inicial (sin transición) o panel interno: sin View Transition.
  if (!animate || !isPublicRoute(pathname)) {
    return <>{children}</>;
  }

  return (
    <ViewTransition enter="page-fade" exit="page-fade">
      {children}
    </ViewTransition>
  );
}
