// components/Preloader.tsx
// ============================================================
// PRELOADER DE MARCA — DESINTEGRACIÓN ORGÁNICA (~1.4 s)
//
// · Solo se muestra en la CARGA INICIAL del sitio (entrada directa
//   o recarga). Como vive en app/layout.tsx, no se remonta en las
//   navegaciones internas: esas usan View Transitions (app/template.tsx)
//   y así el preloader nunca tapa la transición.
// · Fondo hueso + logo + contador 00 → 100 centrados.
// · Salida: ruido procedural SVG (feTurbulence) que erosiona la
//   pantalla con una máscara y la desplaza como papel quemado.
//   La erosión llega a su umbral máximo (cobertura 0 %) antes de
//   desmontar: la animación nunca se corta a la mitad.
//   Si el navegador no soporta la máscara/filtro, el fundido
//   final garantiza que el overlay siempre desaparezca.
// · pointer-events: none → nunca bloquea la interacción.
// ============================================================

"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";

// Presupuesto total: ~1.4 s (cinematográfico). Contador y
// desintegración se solapan; el desmontaje ocurre SIEMPRE después de
// que la erosión y el desplazamiento hayan llegado a su valor final.
const COUNT_MS = 620;
const DISSOLVE_START_MS = 600;
const DISSOLVE_DURATION_MS = 720;
const DISSOLVE_END_MS = DISSOLVE_START_MS + DISSOLVE_DURATION_MS;
// 80 ms de cola: el componente se desmonta con la erosión ya completa.
const TOTAL_MS = DISSOLVE_END_MS + 80;
const MAX_DISPLACEMENT = 150;
const ERODE_SLOPE = 40;
// > 1: el umbral supera el ruido máximo y la máscara queda 100 %
// transparente al final (erosión completa, sin "islas" residuales).
const ERODE_TO = 1.08;

function clamp01(value: number) {
  return Math.min(1, Math.max(0, value));
}

/** Ease-out cúbico: arranca con fuerza y se asienta suavemente. */
function easeOutCubic(value: number) {
  return 1 - Math.pow(1 - value, 3);
}

export default function Preloader() {
  const [visible, setVisible] = useState(true);

  const overlayRef = useRef<HTMLDivElement>(null);
  const counterRef = useRef<HTMLSpanElement>(null);
  const displacementRef = useRef<SVGFEDisplacementMapElement>(null);
  const erodeRef = useRef<SVGFEFuncAElement>(null);

  // Una sola reproducción por carga de página. Al estar en el layout,
  // las navegaciones internas no vuelven a montar este componente.
  useEffect(() => {
    const overlay = overlayRef.current;
    const counter = counterRef.current;

    if (overlay) {
      overlay.classList.remove("is-dissolving");
      overlay.style.opacity = "";
      overlay.style.transition = "";
    }
    if (counter) counter.textContent = "00";
    erodeRef.current?.setAttribute("intercept", "0");
    displacementRef.current?.setAttribute("scale", "0");

    const reducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    ).matches;

    // Accesibilidad: sin movimiento, solo un desvanecido breve.
    if (reducedMotion) {
      if (overlay) overlay.style.transition = "opacity 180ms ease";

      const fadeAt = window.setTimeout(() => {
        if (overlay) overlay.style.opacity = "0";
      }, 120);
      const removeAt = window.setTimeout(() => setVisible(false), 320);

      return () => {
        window.clearTimeout(fadeAt);
        window.clearTimeout(removeAt);
      };
    }

    const startedAt = performance.now();
    let frame = 0;

    // Red de seguridad: si requestAnimationFrame no avanza (pestaña en
    // segundo plano, webview con el renderer pausado, ahorro de batería),
    // el overlay se retira igualmente. Nunca debe quedar una capa opaca
    // sobre la página.
    const failsafe = window.setTimeout(
      () => setVisible(false),
      TOTAL_MS + 900
    );

    const tick = (now: number) => {
      const elapsed = now - startedAt;

      // 1) Contador 00 → 100 (620 ms)
      const count = Math.min(
        100,
        Math.round((elapsed / COUNT_MS) * 100)
      );
      if (counterRef.current) {
        counterRef.current.textContent = String(count).padStart(2, "0");
      }

      // 2) Desintegración solapada: erosión por ruido + desplazamiento.
      const progress = clamp01(
        (elapsed - DISSOLVE_START_MS) / DISSOLVE_DURATION_MS
      );

      if (progress > 0 && overlayRef.current) {
        overlayRef.current.classList.add("is-dissolving");

        // Erosión: contenida al inicio y acelerando al final, como
        // papel que se quema desde los bordes hacia el centro.
        const erode = Math.pow(progress, 1.9);
        const threshold = ERODE_TO * erode;
        erodeRef.current?.setAttribute(
          "intercept",
          String(-threshold * ERODE_SLOPE)
        );

        // Desplazamiento orgánico con ease-out: el “desgarro” avanza
        // rápido al inicio de la disolución y se asienta al final.
        const drift = easeOutCubic(progress);
        displacementRef.current?.setAttribute(
          "scale",
          String(drift * MAX_DISPLACEMENT)
        );

        // Fundido de seguridad para navegadores sin mask/filter.
        // Solo en el último tramo, cuando la erosión ya es total.
        const fade = clamp01((progress - 0.72) / 0.28);
        overlayRef.current.style.opacity = String(1 - fade);
      }

      if (elapsed < TOTAL_MS) {
        frame = requestAnimationFrame(tick);
      } else {
        setVisible(false);
      }
    };

    frame = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(frame);
      window.clearTimeout(failsafe);
    };
  }, []);

  if (!visible) return null;

  return (
    <div className="preloader-root">
      {/* Filtros y máscara procedural. El SVG está a tamaño viewport
          para que las unidades de usuario coincidan con la pantalla. */}
      <svg
        aria-hidden="true"
        focusable="false"
        className="pointer-events-none fixed inset-0 h-full w-full"
      >
        <defs>
          {/* Ruido que desplaza/rompe el contenido (papel quemado) */}
          <filter
            id="ghl-preloader-tear"
            x="-20%"
            y="-20%"
            width="140%"
            height="140%"
            colorInterpolationFilters="sRGB"
          >
            <feTurbulence
              type="fractalNoise"
              baseFrequency="0.012 0.02"
              numOctaves="3"
              seed="9"
              result="noise"
            />
            <feDisplacementMap
              ref={displacementRef}
              in="SourceGraphic"
              in2="noise"
              scale="0"
              xChannelSelector="R"
              yChannelSelector="G"
            />
          </filter>

          {/* R: ruido → alpha (RGB blanco), luego umbral animado.
              Al subir el intercept, el blanco se agujerea. */}
          <filter
            id="ghl-preloader-erode-filter"
            x="0%"
            y="0%"
            width="100%"
            height="100%"
            colorInterpolationFilters="sRGB"
          >
            <feTurbulence
              type="fractalNoise"
              baseFrequency="0.011"
              numOctaves="4"
              seed="23"
              result="noise"
            />
            <feColorMatrix
              in="noise"
              type="matrix"
              values="0 0 0 0 1
                      0 0 0 0 1
                      0 0 0 0 1
                      1 0 0 0 0"
              result="whiteNoise"
            />
            <feComponentTransfer in="whiteNoise">
              <feFuncA
                ref={erodeRef}
                type="linear"
                slope={ERODE_SLOPE}
                intercept="0"
              />
            </feComponentTransfer>
            <feGaussianBlur stdDeviation="0.35" />
          </filter>

          <mask
            id="ghl-preloader-erode"
            maskUnits="userSpaceOnUse"
            maskContentUnits="userSpaceOnUse"
            x="0"
            y="0"
            width="100%"
            height="100%"
          >
            <rect
              width="100%"
              height="100%"
              fill="white"
              filter="url(#ghl-preloader-erode-filter)"
            />
          </mask>
        </defs>
      </svg>

      <div
        ref={overlayRef}
        className="preloader-surface fixed inset-0 flex flex-col items-center justify-center overflow-hidden"
        role="status"
        aria-live="polite"
        aria-label="Cargando Hotel Lago Titicaca"
      >
        {/* Textura de papel muy sutil sobre el hueso */}
        <div
          aria-hidden="true"
          className="preloader-paper absolute inset-0"
        />

        <div
          aria-hidden="true"
          className="preloader-mark relative flex flex-col items-center px-6"
        >
          <Image
            src="/images/Logo-final.png"
            alt=""
            width={116}
            height={94}
            priority
            className="h-[86px] w-auto object-contain sm:h-[104px]"
          />

          <span className="mt-6 font-sans text-[10px] font-bold uppercase tracking-[0.42em] text-[#0B1938] sm:text-[11px]">
            Hotel Lago Titicaca
          </span>

          <span className="mt-5 flex items-baseline gap-1 text-[#0B1938]">
            <span
              ref={counterRef}
              className="font-display text-5xl font-black leading-none tabular-nums sm:text-6xl"
            >
              00
            </span>
            <span className="text-xs font-bold text-[#C5A059] sm:text-sm">
              %
            </span>
          </span>

          <span
            aria-hidden="true"
            className="mt-6 block h-px w-24 overflow-hidden bg-[#0B1938]/15"
          >
            <span className="preloader-line block h-full w-full bg-[#C5A059]" />
          </span>
        </div>
      </div>
    </div>
  );
}
