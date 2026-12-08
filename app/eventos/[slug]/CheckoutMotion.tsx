// app/eventos/[slug]/CheckoutMotion.tsx
// ============================================================
// RELEVO DEL CTA DE COMPRA (MÓVIL) — UNA SOLA FUENTE DE VERDAD
//
// El botón del Hero y la barra flotante leen el MISMO MotionValue de
// scroll (un único listener pasivo) y las MISMAS constantes de relevo.
// Así es imposible que una animación se adelante a la otra.
//
// Cronología (p = progreso del relevo, 0 → 1):
//   · Hero: se desvanece y encoge en [0, 0.62].
//   · Barra: ya empieza a subir (todavía bajo el borde inferior, fuera
//     de pantalla) desde p = 0.5, pero su visibilidad está cerrada
//     hasta p ≥ 0.62. Cuando el Hero llega a opacity 0, la barra mide
//     su primera franja visible. Nunca se ven los dos a la vez.
// En escritorio no existe barra flotante: el CTA del Hero queda fijo.
// ============================================================

"use client";

import { useEffect, useSyncExternalStore, type ReactNode } from "react";
import {
  cubicBezier,
  easeOut,
  motion,
  motionValue,
  useReducedMotion,
  useTransform,
  type MotionValue,
} from "framer-motion";

const MOBILE_QUERY = "(max-width: 767px)";

/** Curva "settle" de la casa: entra decidida y aterriza sin rebote. */
const SETTLE_EASE = cubicBezier(0.22, 1, 0.36, 1);

/* ------------------------------------------------------------------
   VENTANA DEL RELEVO
   Se expresa en píxeles de scroll desde el inicio del documento.
   Ambos componentes consumen exactamente estas constantes.
   ------------------------------------------------------------------ */
const HANDOFF_START = 60;
const HANDOFF_END = 260;

/** Progreso en el que el Hero ya es invisible (opacity 0). */
const HERO_GONE_AT = 0.62;
/** La barra arranca su subida un poco antes: por entonces aún está
 *  totalmente fuera de pantalla, así que se percibe como una fusión. */
const BAR_RISE_AT = 0.5;

/* ------------------------------------------------------------------
   FUENTE ÚNICA DE SCROLL
   Un solo MotionValue compartido + un solo listener. Ni el Hero ni la
   barra crean su propio observer: leen el mismo valor, en el mismo
   frame, con una sola definición del rango.
   ------------------------------------------------------------------ */
const handoffScroll = motionValue(0);
let handoffSubscribers = 0;
let detachHandoff: (() => void) | null = null;

function attachHandoff() {
  if (typeof window === "undefined" || detachHandoff) return;

  const read = () => handoffScroll.set(window.scrollY);
  read();

  window.addEventListener("scroll", read, { passive: true });
  window.addEventListener("resize", read);
  window.addEventListener("orientationchange", read);

  detachHandoff = () => {
    window.removeEventListener("scroll", read);
    window.removeEventListener("resize", read);
    window.removeEventListener("orientationchange", read);
    detachHandoff = null;
  };
}

function useHandoffScroll(): MotionValue<number> {
  useEffect(() => {
    handoffSubscribers += 1;
    attachHandoff();

    return () => {
      handoffSubscribers -= 1;
      if (handoffSubscribers === 0) {
        detachHandoff?.();
        handoffScroll.set(0);
      }
    };
  }, []);

  return handoffScroll;
}

/** Progreso 0 → 1 del relevo, compartido por ambos componentes. */
function useHandoffProgress(): MotionValue<number> {
  const scroll = useHandoffScroll();
  return useTransform(scroll, [HANDOFF_START, HANDOFF_END], [0, 1]);
}

/* ------------------------------------------------------------------
   MEDIA QUERY A PRUEBA DE WEBVIEWS
   `addEventListener` no existe en Safari < 14 ni en algunos WebViews
   antiguos. Si el efecto lanzaba, `isMobile` se quedaba en false y el
   CTA del Hero NUNCA se desvanecía: se veía junto a la barra flotante.
   ------------------------------------------------------------------ */
function subscribeMobile(onChange: () => void) {
  const query = window.matchMedia(MOBILE_QUERY);

  if (typeof query.addEventListener === "function") {
    query.addEventListener("change", onChange);
    return () => query.removeEventListener("change", onChange);
  }

  query.addListener(onChange);
  return () => query.removeListener(onChange);
}

function getMobileSnapshot() {
  return window.matchMedia(MOBILE_QUERY).matches;
}

function getMobileServerSnapshot() {
  return false;
}

function useIsMobile() {
  return useSyncExternalStore(
    subscribeMobile,
    getMobileSnapshot,
    getMobileServerSnapshot
  );
}

/** Envuelve el CTA del Hero y lo desvanece en la primera mitad del relevo. */
export function HeroCheckoutFade({ children }: { children: ReactNode }) {
  const progress = useHandoffProgress();
  const reduceMotion = useReducedMotion();
  const isMobile = useIsMobile();

  // Llega a 0 exactamente en HERO_GONE_AT, el mismo punto en el que la
  // barra flotante recibe permiso para pintarse.
  const opacity = useTransform(progress, [0, HERO_GONE_AT], [1, 0], {
    ease: easeOut,
  });
  const scale = useTransform(progress, [0, HERO_GONE_AT], [1, 0.97], {
    ease: easeOut,
  });

  return (
    <motion.div
      className="w-full"
      style={
        isMobile
          ? reduceMotion
            ? { opacity }
            : { opacity, scale }
          : { opacity: 1 }
      }
    >
      {children}
    </motion.div>
  );
}

/** Barra de compra fija que releva al CTA del Hero en móvil. */
export function MobileCheckoutBar({ children }: { children: ReactNode }) {
  const progress = useHandoffProgress();
  const reduceMotion = useReducedMotion();

  // Sube desde fuera de la pantalla mientras el Hero termina de irse.
  const y = useTransform(progress, [BAR_RISE_AT, 1], ["110%", "0%"], {
    ease: SETTLE_EASE,
  });
  const opacity = useTransform(progress, [HERO_GONE_AT, 0.8], [0, 1], {
    ease: easeOut,
  });
  // Regla dura: antes de HERO_GONE_AT la barra no existe visualmente,
  // ni siquiera como una franja asomando por el borde inferior.
  const visibility = useTransform(progress, (value) =>
    value >= HERO_GONE_AT ? "visible" : "hidden"
  );
  // Solo es interactiva cuando ya está prácticamente dentro.
  const pointerEvents = useTransform(progress, (value) =>
    value > HERO_GONE_AT + 0.06 ? "auto" : "none"
  );

  return (
    <motion.div
      className="md:hidden fixed bottom-0 left-0 w-full z-50 bg-white/95 backdrop-blur-lg border-t border-gray-200 px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] shadow-[0_-8px_20px_rgba(0,0,0,0.08)] opacity-0"
      style={
        reduceMotion
          ? { opacity, visibility, pointerEvents }
          : { y, opacity, visibility, pointerEvents }
      }
    >
      {children}
    </motion.div>
  );
}
