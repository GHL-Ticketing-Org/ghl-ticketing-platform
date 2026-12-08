// app/admin/contenido/page.tsx
import { prisma } from "@/lib/prisma";
import Link from "next/link";
import { ArrowLeft, Sliders, Globe } from "lucide-react";
import CmsContentEditor from "@/components/admin/CmsContentEditor";
import { HOME_FEED_KEY } from "@/lib/galeria-feed";

export const dynamic = "force-dynamic";

export default async function AdminContenidoPage() {
  const [heroContent, galleryContent, aboutContent, faqsContent, feedContent] =
    await Promise.all([
      prisma.siteContent.findUnique({ where: { key: "home_hero" } }),
      prisma.siteContent.findUnique({ where: { key: "home_gallery" } }),
      prisma.siteContent.findUnique({ where: { key: "about_us" } }),
      prisma.siteContent.findUnique({ where: { key: "faqs" } }),
      prisma.siteContent.findUnique({ where: { key: HOME_FEED_KEY } }),
    ]);

  return (
    <div className="p-4 sm:p-6 md:p-10 max-w-[1300px] mx-auto">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-8">
        <div>
          <Link
            href="/admin"
            className="text-xs font-bold text-slate-500 hover:text-[#1D5BFF] uppercase tracking-wider flex items-center gap-1.5 mb-3 transition-all duration-200"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> Volver al Panel
          </Link>
          <div className="flex items-center gap-3">
            <div className="bg-blue-50 border border-blue-200 p-2.5 rounded-xl">
              <Sliders className="w-6 h-6 text-[#1D5BFF]" />
            </div>
            <div>
              <h1 className="text-3xl font-display font-black text-[#0B1938] uppercase tracking-tight">
                Gestor de Contenido (CMS)
              </h1>
              <p className="text-slate-500 text-xs mt-0.5 font-medium">
                Autogestión total: personaliza el Hero, fotos de galería, información corporativa y FAQs.
              </p>
            </div>
          </div>
        </div>

        <Link
          href="/"
          className="inline-flex items-center gap-2 bg-white hover:bg-gray-50 border border-gray-200 text-slate-600 px-4 py-2.5 rounded-xl text-xs font-bold uppercase tracking-wider transition-all duration-200"
        >
          <Globe className="w-4 h-4 text-[#1D5BFF]" /> Ver Sitio Web
        </Link>
      </div>

      <CmsContentEditor
        initialHero={heroContent?.content}
        initialGallery={galleryContent?.content}
        initialAbout={aboutContent?.content}
        initialFaqs={faqsContent?.content}
        initialFeed={feedContent?.content}
      />
    </div>
  );
}
