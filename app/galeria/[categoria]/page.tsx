// app/galeria/[categoria]/page.tsx
import Link from "next/link";
import { notFound } from "next/navigation";
import { CalendarDays } from "lucide-react";
import { prisma } from "@/lib/prisma";
import {
  GALERIA_CATEGORIES,
  HOME_FEED_KEY,
  getGaleriaCategoria,
  parseGaleriaFeed,
  type GaleriaFeedItem,
} from "@/lib/galeria-feed";
import GalleryFeed from "@/components/galeria/GalleryFeed";
import EmptyState from "@/components/galeria/EmptyState";
import PublicHeader from "@/components/PublicHeader";
import PublicFooter from "@/components/PublicFooter";

export const dynamic = "force-dynamic";

interface PageProps {
  params: Promise<{ categoria: string }>;
}

export async function generateMetadata({ params }: PageProps) {
  const { categoria } = await params;
  const category = getGaleriaCategoria(categoria);

  if (!category) return { title: "Galería no encontrada | GHL Titicaca" };

  return {
    title: `${category.label} | Galería GHL Titicaca`,
    description: `Galería visual de ${category.label} en GHL Lago Titicaca.`,
  };
}

export default async function GaleriaCategoriaPage({ params }: PageProps) {
  const { categoria } = await params;
  const category = getGaleriaCategoria(categoria);

  if (!category) notFound();

  let items: GaleriaFeedItem[] = [];

  try {
    const feed = await prisma.siteContent.findUnique({
      where: { key: HOME_FEED_KEY },
    });
    items = parseGaleriaFeed(feed?.content).filter(
      (item) => item.category === category.slug
    );
  } catch (error) {
    console.error(
      `[galeria] No se pudo cargar el feed de ${category.slug}:`,
      error
    );
  }

  return (
    <main className="min-h-screen bg-[#09090B] text-white">
      <PublicHeader theme="dark" />

      <section className="relative overflow-hidden border-b border-white/10">
        <div className="pointer-events-none absolute -top-32 left-1/2 h-72 w-72 -translate-x-1/2 rounded-full bg-[#C5A059]/10 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-24 right-0 h-64 w-64 rounded-full bg-[#0F4C81]/25 blur-3xl" />

        <div className="relative mx-auto max-w-7xl px-4 pb-8 pt-12 sm:px-6 sm:pb-10 sm:pt-16">
          <div className="mb-4 flex items-center gap-3">
            <span className="h-[2px] w-8 bg-[#C5A059]" />
            <span className="text-[10px] font-black uppercase tracking-[0.35em] text-[#C5A059]">
              Galería de experiencias
            </span>
          </div>

          <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <h1 className="font-display text-4xl font-black uppercase tracking-tight text-white sm:text-6xl">
                {category.label}
              </h1>
              <p className="mt-3 max-w-xl text-sm leading-relaxed text-slate-400 sm:text-base">
                {category.description}. Los mejores momentos de{" "}
                {category.label} en el Lago Titicaca.
              </p>
            </div>

            {items.length > 0 && (
              <span className="w-fit rounded-full border border-white/10 bg-white/[0.04] px-4 py-2 text-[10px] font-black uppercase tracking-widest text-slate-300">
                {items.length} {items.length === 1 ? "foto" : "fotos"}
              </span>
            )}
          </div>

          <nav
            aria-label="Categorías de la galería"
            className="no-scrollbar mt-8 flex gap-2 overflow-x-auto pb-1"
          >
            {GALERIA_CATEGORIES.map((item) => {
              const active = item.slug === category.slug;

              return (
                <Link
                  key={item.slug}
                  href={`/galeria/${item.slug}`}
                  aria-current={active ? "page" : undefined}
                  className={`inline-flex min-h-[40px] shrink-0 items-center rounded-full border px-4 py-2 text-[10px] font-black uppercase tracking-widest transition-colors ${
                    active
                      ? "border-[#C5A059] bg-[#C5A059] text-[#0A1F2E]"
                      : "border-white/15 bg-white/[0.03] text-slate-300 hover:border-white/40 hover:text-white"
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 py-10 sm:px-6 sm:py-14">
        {items.length === 0 ? (
          <EmptyState
            categoryLabel={category.label}
            message={category.emptyMessage}
          />
        ) : (
          <GalleryFeed items={items} categoryLabel={category.label} />
        )}
      </section>

      <div className="mx-auto max-w-7xl px-4 pb-16 sm:px-6">
        <div className="flex flex-col items-center justify-between gap-4 rounded-2xl border border-white/10 bg-white/[0.03] px-6 py-6 text-center sm:flex-row sm:text-left">
          <div>
            <p className="font-display text-lg font-black uppercase tracking-wide text-white">
              ¿Listo para vivirlo en persona?
            </p>
            <p className="mt-1 text-xs text-slate-400">
              Revisa nuestros próximos eventos y asegura tu lugar.
            </p>
          </div>
          <Link
            href="/eventos"
            className="inline-flex min-h-[44px] shrink-0 items-center gap-2 rounded-xl bg-[#0F4C81] px-6 py-3 text-xs font-black uppercase tracking-widest text-white transition-colors hover:bg-[#C5A059] hover:text-[#0A1F2E]"
          >
            <CalendarDays className="h-4 w-4" /> Ver eventos
          </Link>
        </div>
      </div>

      <PublicFooter />
    </main>
  );
}
