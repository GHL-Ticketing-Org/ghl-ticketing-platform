// components/galeria/GalleryFeed.tsx
"use client";

import Image from "next/image";
import { createPortal } from "react-dom";
import { useCallback, useEffect, useState } from "react";
import { ChevronLeft, ChevronRight, X, ZoomIn, ZoomOut } from "lucide-react";
import type { GaleriaFeedItem } from "@/lib/galeria-feed";

interface GalleryFeedProps {
  items: GaleriaFeedItem[];
  categoryLabel: string;
  variant?: "dark" | "light";
  onLightboxChange?: (isOpen: boolean) => void;
}

export default function GalleryFeed({
  items,
  categoryLabel,
  variant = "dark",
  onLightboxChange,
}: GalleryFeedProps) {
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const [zoomed, setZoomed] = useState(false);

  const isLight = variant === "light";
  const activeItem =
    activeIndex === null ? null : items[activeIndex] ?? null;

  const close = useCallback(() => {
    setZoomed(false);
    setActiveIndex(null);
  }, []);

  const showNext = useCallback(() => {
    setZoomed(false);
    setActiveIndex((current) =>
      current === null || items.length === 0
        ? current
        : (current + 1) % items.length
    );
  }, [items.length]);

  const showPrev = useCallback(() => {
    setZoomed(false);
    setActiveIndex((current) =>
      current === null || items.length === 0
        ? current
        : (current - 1 + items.length) % items.length
    );
  }, [items.length]);

  // Avisa al modal contenedor para que Escape no cierre ambos a la vez.
  useEffect(() => {
    onLightboxChange?.(activeIndex !== null);
  }, [activeIndex, onLightboxChange]);

  useEffect(() => {
    return () => onLightboxChange?.(false);
  }, [onLightboxChange]);

  useEffect(() => {
    if (activeIndex === null) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") close();
      if (event.key === "ArrowRight") {
        event.preventDefault();
        showNext();
      }
      if (event.key === "ArrowLeft") {
        event.preventDefault();
        showPrev();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, [activeIndex, close, showNext, showPrev]);

  const lightbox =
    activeItem && activeIndex !== null ? (
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`Visor de fotos de ${categoryLabel}`}
        className="fixed inset-0 z-[200] flex flex-col bg-black"
        onClick={close}
      >
        <div
          className="flex shrink-0 items-center justify-between gap-3 px-4 py-3 sm:px-6"
          onClick={(event) => event.stopPropagation()}
        >
          <span className="text-xs font-bold uppercase tracking-[0.2em] text-white/60">
            {activeIndex + 1} / {items.length}
          </span>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setZoomed((value) => !value)}
              aria-label={zoomed ? "Reducir imagen" : "Ampliar imagen"}
              className="inline-flex h-11 w-11 items-center justify-center rounded-full bg-white/10 text-white transition-colors hover:bg-[#C5A059] hover:text-[#0A1F2E]"
            >
              {zoomed ? (
                <ZoomOut className="h-5 w-5" />
              ) : (
                <ZoomIn className="h-5 w-5" />
              )}
            </button>
            <button
              type="button"
              onClick={close}
              aria-label="Cerrar visor"
              className="inline-flex h-11 w-11 items-center justify-center rounded-full bg-white/10 text-white transition-colors hover:bg-white/20"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        <div
          className="relative min-h-0 flex-1 overflow-hidden px-2 sm:px-14"
          onClick={(event) => event.stopPropagation()}
          onDoubleClick={() => setZoomed((value) => !value)}
        >
          <Image
            src={activeItem.url}
            alt={activeItem.caption || `${categoryLabel} ${activeIndex + 1}`}
            fill
            sizes="100vw"
            quality={90}
            priority
            className={`object-contain transition-transform duration-300 ease-out ${
              zoomed ? "scale-150 sm:scale-[1.75]" : "scale-100"
            }`}
          />

          {items.length > 1 && (
            <>
              <button
                type="button"
                onClick={showPrev}
                aria-label="Imagen anterior"
                className="absolute left-1 top-1/2 inline-flex h-12 w-12 -translate-y-1/2 items-center justify-center rounded-full bg-white/10 text-white backdrop-blur-sm transition-colors hover:bg-[#C5A059] hover:text-[#0A1F2E] sm:left-3"
              >
                <ChevronLeft className="h-7 w-7" />
              </button>
              <button
                type="button"
                onClick={showNext}
                aria-label="Imagen siguiente"
                className="absolute right-1 top-1/2 inline-flex h-12 w-12 -translate-y-1/2 items-center justify-center rounded-full bg-white/10 text-white backdrop-blur-sm transition-colors hover:bg-[#C5A059] hover:text-[#0A1F2E] sm:right-3"
              >
                <ChevronRight className="h-7 w-7" />
              </button>
            </>
          )}
        </div>

        <div
          className="shrink-0 px-5 pb-6 pt-3 text-center sm:px-8"
          onClick={(event) => event.stopPropagation()}
        >
          {activeItem.caption && (
            <p className="mx-auto max-w-2xl text-sm font-medium leading-relaxed text-white/90">
              {activeItem.caption}
            </p>
          )}
          <p className="mt-2 text-[10px] font-black uppercase tracking-[0.35em] text-[#C5A059]">
            {categoryLabel}
          </p>
          <p className="mt-2 hidden text-[10px] text-white/40 sm:block">
            Doble clic en la imagen para hacer zoom
          </p>
        </div>
      </div>
    ) : null;

  return (
    <>
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4">
        {items.map((item, index) => (
          <button
            key={`${item.url}-${index}`}
            type="button"
            onClick={() => {
              setZoomed(false);
              setActiveIndex(index);
            }}
            aria-label={`Abrir imagen ${index + 1} de ${items.length}${
              item.caption ? `: ${item.caption}` : ""
            }`}
            className={`group relative aspect-square overflow-hidden rounded-xl border text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-[#C5A059] focus-visible:ring-offset-2 sm:rounded-2xl ${
              isLight
                ? "border-gray-200 bg-gray-100 focus-visible:ring-offset-white"
                : "border-white/10 bg-white/[0.03] focus-visible:ring-offset-[#09090B]"
            }`}
          >
            <Image
              src={item.url}
              alt={item.caption || `${categoryLabel} ${index + 1}`}
              fill
              sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 25vw"
              className="object-cover transition-transform duration-700 ease-out group-hover:scale-110"
            />

            <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/10 to-transparent opacity-70 transition-opacity duration-300 group-hover:opacity-100" />

            <div className="absolute inset-x-0 bottom-0 translate-y-0 p-3 opacity-100 transition-all duration-300 sm:translate-y-1 sm:p-4 sm:opacity-0 sm:group-hover:translate-y-0 sm:group-hover:opacity-100">
              {item.caption ? (
                <p className="line-clamp-2 text-xs font-semibold leading-snug text-white drop-shadow">
                  {item.caption}
                </p>
              ) : (
                <span className="text-[10px] font-black uppercase tracking-[0.2em] text-white/80">
                  Ver foto
                </span>
              )}
            </div>
          </button>
        ))}
      </div>

      {lightbox && typeof document !== "undefined"
        ? createPortal(lightbox, document.body)
        : null}
    </>
  );
}
