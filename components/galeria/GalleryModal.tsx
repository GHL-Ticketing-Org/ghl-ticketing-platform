// components/galeria/GalleryModal.tsx
"use client";

import { useEffect, useMemo, useState } from "react";
import { Images, X } from "lucide-react";
import {
  GALERIA_CATEGORIES,
  type GaleriaCategoriaSlug,
  type GaleriaFeedItem,
} from "@/lib/galeria-feed";
import GalleryFeed from "@/components/galeria/GalleryFeed";
import EmptyState from "@/components/galeria/EmptyState";

interface GalleryModalProps {
  isOpen: boolean;
  category: GaleriaCategoriaSlug;
  items: GaleriaFeedItem[];
  onClose: () => void;
  onCategoryChange: (category: GaleriaCategoriaSlug) => void;
}

export default function GalleryModal({
  isOpen,
  category,
  items,
  onClose,
  onCategoryChange,
}: GalleryModalProps) {
  const [isLightboxOpen, setIsLightboxOpen] = useState(false);

  const activeCategory =
    GALERIA_CATEGORIES.find((item) => item.slug === category) ??
    GALERIA_CATEGORIES[0];

  const filteredItems = useMemo(
    () => items.filter((item) => item.category === activeCategory.slug),
    [items, activeCategory.slug]
  );

  useEffect(() => {
    if (!isOpen) {
      return;
    }

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const handleKeyDown = (event: KeyboardEvent) => {
      // El lightbox maneja su propio Escape para no cerrar ambos a la vez.
      if (event.key === "Escape" && !isLightboxOpen) {
        onClose();
      }
    };

    window.addEventListener("keydown", handleKeyDown);

    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, [isOpen, isLightboxOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-[120] flex items-center justify-center bg-black/60 p-2 backdrop-blur-sm animate-in fade-in duration-200 sm:p-6"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="gallery-modal-title"
        className="relative flex max-h-[92vh] w-full max-w-6xl flex-col overflow-hidden rounded-2xl border border-white/60 bg-white shadow-2xl animate-in zoom-in-95 fade-in duration-200 sm:rounded-3xl"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="shrink-0 border-b border-gray-100 bg-gradient-to-r from-[#F4F6F8] via-white to-[#F4F6F8] px-4 pb-4 pt-5 sm:px-8 sm:pb-5 sm:pt-6">
          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0">
              <div className="mb-1.5 flex items-center gap-2.5">
                <span className="h-[2px] w-7 bg-[#C5A059]" />
                <span className="text-[9px] font-black uppercase tracking-[0.3em] text-[#C5A059] sm:text-[10px]">
                  Galería de experiencias
                </span>
              </div>
              <h2
                id="gallery-modal-title"
                className="truncate font-display text-2xl font-black uppercase tracking-tight text-[#0F4C81] sm:text-4xl"
              >
                {activeCategory.label}
              </h2>
              <p className="mt-1 flex items-center gap-1.5 text-[11px] font-medium text-gray-500 sm:text-xs">
                <Images className="h-3.5 w-3.5 text-[#0F4C81]" />
                {activeCategory.description}
                {filteredItems.length > 0 && (
                  <>
                    <span className="text-gray-300">•</span>
                    <span>
                      {filteredItems.length}{" "}
                      {filteredItems.length === 1 ? "foto" : "fotos"}
                    </span>
                  </>
                )}
              </p>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Cerrar galería"
              className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-[#0F4C81]/15 bg-white text-[#0F4C81] shadow-sm transition-colors hover:border-[#0F4C81] hover:bg-[#0F4C81] hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-[#C5A059] focus-visible:ring-offset-2"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          <nav
            aria-label="Categorías de la galería"
            className="hide-scrollbar mt-4 flex gap-2 overflow-x-auto pb-1"
          >
            {GALERIA_CATEGORIES.map((item) => {
              const active = item.slug === activeCategory.slug;

              return (
                <button
                  key={item.slug}
                  type="button"
                  onClick={() => {
                    setIsLightboxOpen(false);
                    onCategoryChange(item.slug);
                  }}
                  aria-current={active ? "page" : undefined}
                  className={`inline-flex min-h-[38px] shrink-0 items-center rounded-full border px-3.5 py-2 text-[10px] font-black uppercase tracking-widest transition-colors ${
                    active
                      ? "border-[#0F4C81] bg-[#0F4C81] text-white"
                      : "border-gray-200 bg-white text-gray-500 hover:border-[#C5A059] hover:text-[#0F4C81]"
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto bg-white px-4 py-5 sm:px-8 sm:py-7">
          {filteredItems.length === 0 ? (
            <EmptyState
              variant="light"
              categoryLabel={activeCategory.label}
              message={activeCategory.emptyMessage}
              onClose={onClose}
            />
          ) : (
            <GalleryFeed
              key={activeCategory.slug}
              items={filteredItems}
              categoryLabel={activeCategory.label}
              variant="light"
              onLightboxChange={setIsLightboxOpen}
            />
          )}
        </div>

        <div className="shrink-0 border-t border-gray-100 bg-[#F4F6F8] px-4 py-2.5 text-center">
          <p className="text-[9px] font-black uppercase tracking-[0.25em] text-gray-400">
            Toca una foto para ampliarla · Esc o clic fuera para cerrar
          </p>
        </div>
      </div>
    </div>
  );
}
