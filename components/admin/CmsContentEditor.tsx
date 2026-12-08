// components/admin/CmsContentEditor.tsx
"use client";

import { useRef, useState, useTransition } from "react";
import {
  Save,
  Image as ImageIcon,
  Video,
  HelpCircle,
  FileText,
  Plus,
  Trash2,
  CheckCircle2,
  Loader2,
  ArrowLeft,
  ArrowRight,
  Upload,
  LayoutGrid,
  Images,
} from "lucide-react";
import { saveSiteContent } from "@/app/actions/cms";
import {
  GALERIA_CATEGORIES,
  GALERIA_FEED_BUCKET,
  HOME_FEED_KEY,
  parseGaleriaFeed,
  type GaleriaCategoriaSlug,
  type GaleriaFeedItem,
} from "@/lib/galeria-feed";

interface Props {
  initialHero: any;
  initialGallery: any;
  initialAbout: any;
  initialFaqs: any;
  initialFeed: unknown;
}

export default function CmsContentEditor({
  initialHero,
  initialGallery,
  initialAbout,
  initialFaqs,
  initialFeed,
}: Props) {
  const [activeTab, setActiveTab] = useState<
    "hero" | "gallery" | "feed" | "about" | "faqs"
  >("hero");
  const [isPending, startTransition] = useTransition();
  const [savedSuccess, setSavedSuccess] = useState(false);
  const feedFileInputRef = useRef<HTMLInputElement>(null);

  // Estados locales editables
  const [heroData, setHeroData] = useState({
    title: initialHero?.title || "Vive el Lago Titicaca",
    subtitle: initialHero?.subtitle || "Eventos exclusivos, gastronomía y espectáculos de primer nivel en Puno.",
    badge: initialHero?.badge || "Experiencias de Lujo",
    videoUrl: initialHero?.videoUrl || "/videos/evento-1.mp4",
    posterUrl: initialHero?.posterUrl || "/images/fondo-hotel.jpg",
  });

  const [galleryImages, setGalleryImages] = useState<string[]>(
    initialGallery?.images || [
      "/images/hotel1.jpg",
      "/images/hotel2.jpg",
      "/images/hotel3.jpg",
      "/images/hotel4.jpg",
      "/images/hotel5.jpg",
      "/images/hotel6.jpg",
    ]
  );
  const [newGalleryUrl, setNewGalleryUrl] = useState("");

  // Feed Visual (galeria-feed)
  const [feedItems, setFeedItems] = useState<GaleriaFeedItem[]>(() =>
    parseGaleriaFeed(initialFeed)
  );
  const [feedCategory, setFeedCategory] =
    useState<GaleriaCategoriaSlug>("conciertos");
  const [feedUploading, setFeedUploading] = useState(false);
  const [feedError, setFeedError] = useState<string | null>(null);

  const [aboutData, setAboutData] = useState({
    title: initialAbout?.title || "Sobre Nosotros",
    mission: initialAbout?.mission || "Ofrecer la plataforma de ticketing y hospitalidad más segura, elegante y exclusiva de la región sur del Perú.",
    history: initialAbout?.history || "Ubicado a orillas del mítico Lago Titicaca, el Hotel GHL es el epicentro de los espectáculos más memorables.",
  });

  const [faqsList, setFaqsList] = useState<{ question: string; answer: string }[]>(
    initialFaqs?.items || [
      {
        question: "¿Cómo recibo mis entradas luego de comprar?",
        answer: "Una vez verificado tu comprobante de pago, el sistema genera automáticamente un código QR firmado digitalmente que se enviará a tu correo electrónico.",
      },
      {
        question: "¿Puedo transferir mi entrada a otra persona?",
        answer: "Sí, cada código QR es único y al momento del ingreso en portería se validará la autenticidad del boleto.",
      },
      {
        question: "¿Qué métodos de pago aceptan?",
        answer: "Aceptamos transferencias bancarias directas, BCP, BBVA, Interbank, así como Yape y Plin con confirmación casi inmediata.",
      },
    ]
  );

  const handleSave = (tab: "hero" | "gallery" | "feed" | "about" | "faqs") => {
    startTransition(async () => {
      let key = "";
      let content: any = null;

      if (tab === "hero") {
        key = "home_hero";
        content = heroData;
      } else if (tab === "gallery") {
        key = "home_gallery";
        content = { images: galleryImages };
      } else if (tab === "feed") {
        key = HOME_FEED_KEY;
        content = { items: feedItems };
      } else if (tab === "about") {
        key = "about_us";
        content = aboutData;
      } else if (tab === "faqs") {
        key = "faqs";
        content = { items: faqsList };
      }

      const res = await saveSiteContent(key, content);
      if (res.success) {
        setSavedSuccess(true);
        setTimeout(() => setSavedSuccess(false), 3000);
      } else {
        alert("Error al guardar cambios");
      }
    });
  };

  // Helpers para galería
  const addImageToGallery = () => {
    if (!newGalleryUrl.trim()) return;
    setGalleryImages([...galleryImages, newGalleryUrl.trim()]);
    setNewGalleryUrl("");
  };

  const removeGalleryImage = (idx: number) => {
    setGalleryImages(galleryImages.filter((_, i) => i !== idx));
  };

  // Helpers para el Feed Visual
  const MAX_FEED_FILE_SIZE = 5 * 1024 * 1024;
  const FEED_MIME_TYPES = ["image/jpeg", "image/png", "image/webp"];

  const updateFeedItem = (
    idx: number,
    changes: Partial<GaleriaFeedItem>
  ) => {
    setFeedItems((prev) =>
      prev.map((item, i) => (i === idx ? { ...item, ...changes } : item))
    );
  };

  const removeFeedItem = (idx: number) => {
    setFeedItems((prev) => prev.filter((_, i) => i !== idx));
  };

  const moveFeedItem = (idx: number, direction: -1 | 1) => {
    setFeedItems((prev) => {
      const target = idx + direction;
      if (target < 0 || target >= prev.length) return prev;
      const updated = [...prev];
      [updated[idx], updated[target]] = [updated[target], updated[idx]];
      return updated;
    });
  };

  const handleFeedUpload = async (files: FileList | null) => {
    if (!files || files.length === 0) return;

    setFeedError(null);
    setFeedUploading(true);

    const uploaded: GaleriaFeedItem[] = [];
    const errors: string[] = [];

    try {
      for (const file of Array.from(files)) {
        if (!FEED_MIME_TYPES.includes(file.type)) {
          errors.push(`${file.name}: usa JPG, PNG o WebP.`);
          continue;
        }

        if (file.size > MAX_FEED_FILE_SIZE) {
          errors.push(`${file.name}: supera el límite de 5 MB.`);
          continue;
        }

        const body = new FormData();
        body.append("file", file);
        body.append("bucket", GALERIA_FEED_BUCKET);

        try {
          const response = await fetch("/api/admin/upload", {
            method: "POST",
            body,
          });
          const data = (await response.json().catch(() => ({}))) as {
            url?: string;
            error?: string;
          };

          if (!response.ok || !data.url) {
            throw new Error(data.error || `HTTP ${response.status}`);
          }

          uploaded.push({
            url: data.url,
            category: feedCategory,
            caption: "",
          });
        } catch (error) {
          errors.push(
            `${file.name}: ${
              error instanceof Error ? error.message : "error al subir"
            }`
          );
        }
      }

      if (uploaded.length > 0) {
        setFeedItems((prev) => [...prev, ...uploaded]);
      }

      if (errors.length > 0) {
        setFeedError(errors.join(" "));
      }
    } finally {
      setFeedUploading(false);
      if (feedFileInputRef.current) feedFileInputRef.current.value = "";
    }
  };

  // Helpers para FAQs
  const addFaq = () => {
    setFaqsList([...faqsList, { question: "Nueva Pregunta", answer: "Respuesta detallada..." }]);
  };

  const updateFaq = (idx: number, field: "question" | "answer", val: string) => {
    const updated = [...faqsList];
    updated[idx][field] = val;
    setFaqsList(updated);
  };

  const removeFaq = (idx: number) => {
    setFaqsList(faqsList.filter((_, i) => i !== idx));
  };

  const tabClass = (tab: typeof activeTab) =>
    `flex items-center gap-2 py-3 px-5 text-xs font-black uppercase tracking-wider border-b-2 transition-colors whitespace-nowrap ${
      activeTab === tab
        ? "border-[#1D5BFF] text-[#0B1938] bg-blue-50/50"
        : "border-transparent text-slate-500 hover:text-[#0B1938]"
    }`;

  const saveButtonClass =
    "bg-[#1D5BFF] hover:bg-[#1749D6] text-white font-bold text-xs uppercase tracking-widest px-8 py-3.5 rounded-xl transition-colors shadow-sm flex items-center gap-2 disabled:opacity-50 min-h-[44px]";

  const fieldClass =
    "w-full bg-white border border-gray-200 p-3.5 text-slate-800 placeholder:text-slate-400 rounded-xl text-sm outline-none focus:border-[#1D5BFF] focus:ring-2 focus:ring-[#1D5BFF]/10 transition-colors";

  const feedCategoryLabel =
    GALERIA_CATEGORIES.find((category) => category.slug === feedCategory)
      ?.label ?? "Conciertos";

  return (
    <div className="space-y-6">
      {/* TABS DE SELECCIÓN */}
      <div className="flex border-b border-gray-200 overflow-x-auto no-scrollbar gap-2">
        <button onClick={() => setActiveTab("hero")} className={tabClass("hero")}>
          <Video className="w-4 h-4 text-[#1D5BFF]" /> Hero Principal
        </button>

        <button onClick={() => setActiveTab("gallery")} className={tabClass("gallery")}>
          <ImageIcon className="w-4 h-4 text-[#1D5BFF]" /> Galería del Home
        </button>

        <button onClick={() => setActiveTab("feed")} className={tabClass("feed")}>
          <LayoutGrid className="w-4 h-4 text-[#1D5BFF]" /> Galería Feed
        </button>

        <button onClick={() => setActiveTab("about")} className={tabClass("about")}>
          <FileText className="w-4 h-4 text-[#1D5BFF]" /> Sección &quot;Nosotros&quot;
        </button>

        <button onClick={() => setActiveTab("faqs")} className={tabClass("faqs")}>
          <HelpCircle className="w-4 h-4 text-[#1D5BFF]" /> Preguntas Frecuentes (FAQ)
        </button>
      </div>

      {savedSuccess && (
        <div className="bg-emerald-50 border border-emerald-200 text-emerald-700 p-3.5 rounded-xl flex items-center gap-2 text-xs font-bold animate-in fade-in">
          <CheckCircle2 className="w-4 h-4 text-emerald-600" />
          ¡Contenido actualizado y publicado en la web con éxito!
        </div>
      )}

      {/* CONTENIDO DEL TAB HERO */}
      {activeTab === "hero" && (
        <div className="bg-white border border-gray-200 p-6 sm:p-8 rounded-2xl shadow-sm space-y-6">
          <h3 className="text-base font-display font-black text-[#0B1938] uppercase tracking-wider border-b border-gray-200 pb-3">
            Editar Hero Principal (Home)
          </h3>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
            <div>
              <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">
                Título del Hero
              </label>
              <input
                type="text"
                value={heroData.title}
                onChange={(e) => setHeroData({ ...heroData, title: e.target.value })}
                className={fieldClass}
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">
                Insignia / Badge
              </label>
              <input
                type="text"
                value={heroData.badge}
                onChange={(e) => setHeroData({ ...heroData, badge: e.target.value })}
                className={fieldClass}
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">
              Subtítulo Descriptivo
            </label>
            <textarea
              rows={2}
              value={heroData.subtitle}
              onChange={(e) => setHeroData({ ...heroData, subtitle: e.target.value })}
              className={`${fieldClass} resize-none`}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
            <div>
              <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">
                URL del Video de Fondo (mp4 / webm)
              </label>
              <input
                type="text"
                value={heroData.videoUrl}
                onChange={(e) => setHeroData({ ...heroData, videoUrl: e.target.value })}
                className={`${fieldClass} font-mono`}
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">
                URL del Poster de Respaldo (Imagen)
              </label>
              <input
                type="text"
                value={heroData.posterUrl}
                onChange={(e) => setHeroData({ ...heroData, posterUrl: e.target.value })}
                className={`${fieldClass} font-mono`}
              />
            </div>
          </div>

          <div className="flex justify-end pt-3">
            <button
              onClick={() => handleSave("hero")}
              disabled={isPending}
              className={saveButtonClass}
            >
              {isPending ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" /> Guardando...
                </>
              ) : (
                <>
                  <Save className="w-4 h-4" /> Guardar Hero
                </>
              )}
            </button>
          </div>
        </div>
      )}

      {/* CONTENIDO DEL TAB GALERÍA */}
      {activeTab === "gallery" && (
        <div className="bg-white border border-gray-200 p-6 sm:p-8 rounded-2xl shadow-sm space-y-6">
          <h3 className="text-base font-display font-black text-[#0B1938] uppercase tracking-wider border-b border-gray-200 pb-3">
            Galería Fotográfica del Home
          </h3>

          <div className="flex gap-3">
            <input
              type="text"
              placeholder="Pega la URL de una nueva imagen (ej. /images/hotel8.jpg o URL externa)"
              value={newGalleryUrl}
              onChange={(e) => setNewGalleryUrl(e.target.value)}
              className={`flex-1 ${fieldClass} font-mono`}
            />
            <button
              type="button"
              onClick={addImageToGallery}
              className="bg-[#1D5BFF] hover:bg-[#1749D6] text-white px-5 rounded-xl text-xs font-bold uppercase tracking-wider transition-colors flex items-center gap-1.5"
            >
              <Plus className="w-4 h-4" /> Añadir
            </button>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4 pt-2">
            {galleryImages.map((img, idx) => (
              <div
                key={idx}
                className="group relative aspect-video bg-gray-50 border border-gray-200 rounded-xl overflow-hidden flex flex-col justify-end p-2"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={img} alt={`Foto ${idx}`} className="absolute inset-0 w-full h-full object-cover" />
                <div className="absolute inset-0 bg-black/60 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                  <button
                    type="button"
                    onClick={() => removeGalleryImage(idx)}
                    className="bg-red-600 text-white p-2 rounded-lg hover:bg-red-700 transition-colors"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
                <span className="relative z-10 text-[9px] font-mono text-white/80 bg-black/70 px-1.5 py-0.5 rounded truncate">
                  {img}
                </span>
              </div>
            ))}
          </div>

          <div className="flex justify-end pt-3">
            <button
              onClick={() => handleSave("gallery")}
              disabled={isPending}
              className={saveButtonClass}
            >
              {isPending ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" /> Guardando...
                </>
              ) : (
                <>
                  <Save className="w-4 h-4" /> Guardar Galería
                </>
              )}
            </button>
          </div>
        </div>
      )}

      {/* CONTENIDO DEL TAB GALERÍA FEED */}
      {activeTab === "feed" && (
        <div className="bg-white border border-gray-200 p-6 sm:p-8 rounded-2xl shadow-sm space-y-6">
          <div className="border-b border-gray-200 pb-3">
            <h3 className="text-base font-display font-black text-[#0B1938] uppercase tracking-wider">
              Galería Feed (Instagram)
            </h3>
            <p className="text-slate-500 text-xs mt-1">
              Sube fotos a una categoría, ordena su posición y publícalas en{" "}
              <span className="font-mono">/galeria/&lt;categoría&gt;</span>.
            </p>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">
              1. Categoría para las nuevas imágenes
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              {GALERIA_CATEGORIES.map((category) => {
                const selected = feedCategory === category.slug;
                return (
                  <button
                    key={category.slug}
                    type="button"
                    onClick={() => setFeedCategory(category.slug)}
                    className={`rounded-xl border p-3 text-left transition-colors ${
                      selected
                        ? "border-[#1D5BFF] bg-blue-50 text-[#0B1938] shadow-sm"
                        : "border-gray-200 bg-white text-slate-500 hover:border-[#1D5BFF]/40 hover:bg-gray-50"
                    }`}
                  >
                    <span className="block text-xs font-black uppercase tracking-wider">
                      {category.label}
                    </span>
                    <span className="block text-[10px] font-medium mt-0.5">
                      {category.description}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">
              2. Subir imágenes
            </label>
            <div className="flex flex-col sm:flex-row sm:items-center gap-3 rounded-xl border border-dashed border-gray-300 bg-gray-50 p-4">
              <input
                ref={feedFileInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                multiple
                className="hidden"
                onChange={(event) => handleFeedUpload(event.target.files)}
                disabled={feedUploading}
              />
              <button
                type="button"
                onClick={() => feedFileInputRef.current?.click()}
                disabled={feedUploading}
                className="inline-flex items-center justify-center gap-2 bg-[#1D5BFF] hover:bg-[#1749D6] disabled:opacity-60 text-white px-5 py-3 rounded-xl text-xs font-bold uppercase tracking-wider transition-colors shrink-0"
              >
                {feedUploading ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" /> Subiendo...
                  </>
                ) : (
                  <>
                    <Upload className="w-4 h-4" /> Subir imágenes
                  </>
                )}
              </button>
              <p className="text-[11px] text-slate-500 leading-relaxed">
                Se guardarán en la categoría{" "}
                <strong className="text-[#0B1938]">{feedCategoryLabel}</strong>.
                JPG, PNG o WebP · máximo 5 MB por archivo. Puedes seleccionar
                varias a la vez.
              </p>
            </div>
          </div>

          {feedError && (
            <div
              role="alert"
              className="bg-rose-50 border border-rose-200 text-rose-700 p-3.5 rounded-xl text-xs font-semibold leading-relaxed"
            >
              {feedError}
            </div>
          )}

          <div>
            <div className="flex items-center justify-between gap-3 mb-3">
              <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider">
                3. Ordenar y editar ({feedItems.length})
              </label>
              {feedItems.length > 0 && (
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  Usa ← → para reordenar
                </span>
              )}
            </div>

            {feedItems.length === 0 ? (
              <div className="border border-dashed border-gray-300 rounded-xl bg-gray-50 px-6 py-12 text-center">
                <Images className="w-10 h-10 text-slate-300 mx-auto mb-3" />
                <p className="text-sm font-bold text-slate-600">
                  Todavía no hay imágenes en el feed
                </p>
                <p className="text-xs text-slate-400 mt-1">
                  Sube la primera foto para empezar a construir la galería.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                {feedItems.map((item, idx) => {
                  const itemCategory = GALERIA_CATEGORIES.find(
                    (category) => category.slug === item.category
                  );

                  return (
                    <div
                      key={`${item.url}-${idx}`}
                      className="bg-white border border-gray-200 rounded-xl overflow-hidden shadow-sm"
                    >
                      <div className="relative aspect-square bg-gray-100">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={item.url}
                          alt={item.caption || `Imagen ${idx + 1}`}
                          className="absolute inset-0 w-full h-full object-cover"
                        />
                        <span className="absolute left-2 top-2 bg-black/70 text-white text-[9px] font-bold uppercase tracking-wider px-2 py-1 rounded-md backdrop-blur-sm">
                          {idx + 1}. {itemCategory?.label ?? item.category}
                        </span>
                        <div className="absolute right-2 top-2 flex gap-1">
                          <button
                            type="button"
                            onClick={() => moveFeedItem(idx, -1)}
                            disabled={idx === 0}
                            title="Mover izquierda"
                            aria-label="Mover imagen a la izquierda"
                            className="bg-black/70 hover:bg-black/90 disabled:opacity-30 text-white p-1.5 rounded-md transition-colors"
                          >
                            <ArrowLeft className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => moveFeedItem(idx, 1)}
                            disabled={idx === feedItems.length - 1}
                            title="Mover derecha"
                            aria-label="Mover imagen a la derecha"
                            className="bg-black/70 hover:bg-black/90 disabled:opacity-30 text-white p-1.5 rounded-md transition-colors"
                          >
                            <ArrowRight className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => removeFeedItem(idx)}
                            title="Eliminar"
                            aria-label="Eliminar imagen"
                            className="bg-rose-600 hover:bg-rose-700 text-white p-1.5 rounded-md transition-colors"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      <div className="p-3 space-y-2">
                        <select
                          value={item.category}
                          onChange={(event) =>
                            updateFeedItem(idx, {
                              category: event.target
                                .value as GaleriaCategoriaSlug,
                            })
                          }
                          className="w-full bg-white border border-gray-200 px-2.5 py-2 text-slate-700 rounded-lg text-xs font-semibold outline-none focus:border-[#1D5BFF] focus:ring-2 focus:ring-[#1D5BFF]/10 transition-colors"
                        >
                          {GALERIA_CATEGORIES.map((category) => (
                            <option key={category.slug} value={category.slug}>
                              {category.label}
                            </option>
                          ))}
                        </select>
                        <input
                          type="text"
                          value={item.caption}
                          onChange={(event) =>
                            updateFeedItem(idx, { caption: event.target.value })
                          }
                          placeholder="Pie de foto (opcional)"
                          className="w-full bg-white border border-gray-200 px-2.5 py-2 text-slate-700 placeholder:text-slate-400 rounded-lg text-xs outline-none focus:border-[#1D5BFF] focus:ring-2 focus:ring-[#1D5BFF]/10 transition-colors"
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pt-3 border-t border-gray-100">
            <p className="text-[11px] text-slate-400">
              Los cambios se publican al guardar. Las imágenes se eliminan del
              feed, no del bucket de Supabase.
            </p>
            <button
              onClick={() => handleSave("feed")}
              disabled={isPending || feedUploading}
              className={saveButtonClass}
            >
              {isPending ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" /> Guardando...
                </>
              ) : (
                <>
                  <Save className="w-4 h-4" /> Guardar Feed
                </>
              )}
            </button>
          </div>
        </div>
      )}

      {/* CONTENIDO DEL TAB NOSOTROS */}
      {activeTab === "about" && (
        <div className="bg-white border border-gray-200 p-6 sm:p-8 rounded-2xl shadow-sm space-y-6">
          <h3 className="text-base font-display font-black text-[#0B1938] uppercase tracking-wider border-b border-gray-200 pb-3">
            Textos de la Página &quot;Nosotros&quot;
          </h3>

          <div>
            <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">
              Título de la Sección
            </label>
            <input
              type="text"
              value={aboutData.title}
              onChange={(e) => setAboutData({ ...aboutData, title: e.target.value })}
              className={fieldClass}
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">
              Misión / Propósito
            </label>
            <textarea
              rows={3}
              value={aboutData.mission}
              onChange={(e) => setAboutData({ ...aboutData, mission: e.target.value })}
              className={`${fieldClass} resize-none`}
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">
              Historia y Tradición en el Lago
            </label>
            <textarea
              rows={4}
              value={aboutData.history}
              onChange={(e) => setAboutData({ ...aboutData, history: e.target.value })}
              className={`${fieldClass} resize-none`}
            />
          </div>

          <div className="flex justify-end pt-3">
            <button
              onClick={() => handleSave("about")}
              disabled={isPending}
              className={saveButtonClass}
            >
              {isPending ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" /> Guardando...
                </>
              ) : (
                <>
                  <Save className="w-4 h-4" /> Guardar Nosotros
                </>
              )}
            </button>
          </div>
        </div>
      )}

      {/* CONTENIDO DEL TAB FAQS */}
      {activeTab === "faqs" && (
        <div className="bg-white border border-gray-200 p-6 sm:p-8 rounded-2xl shadow-sm space-y-6">
          <div className="flex items-center justify-between border-b border-gray-200 pb-3">
            <h3 className="text-base font-display font-black text-[#0B1938] uppercase tracking-wider">
              Preguntas Frecuentes (FAQ)
            </h3>
            <button
              type="button"
              onClick={addFaq}
              className="bg-[#1D5BFF] hover:bg-[#1749D6] text-white px-3.5 py-1.5 rounded-lg text-xs font-bold uppercase tracking-wider flex items-center gap-1.5 transition-colors"
            >
              <Plus className="w-3.5 h-3.5" /> Agregar Pregunta
            </button>
          </div>

          <div className="space-y-4">
            {faqsList.map((faq, idx) => (
              <div
                key={idx}
                className="bg-gray-50 border border-gray-200 p-4 rounded-xl space-y-3 relative group"
              >
                <div className="flex justify-between items-center">
                  <span className="text-[10px] font-bold text-[#1D5BFF] uppercase tracking-wider">
                    Pregunta #{idx + 1}
                  </span>
                  <button
                    type="button"
                    onClick={() => removeFaq(idx)}
                    className="text-slate-400 hover:text-rose-600 transition-colors p-1"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>

                <input
                  type="text"
                  value={faq.question}
                  onChange={(e) => updateFaq(idx, "question", e.target.value)}
                  placeholder="¿Cuál es la pregunta?"
                  className="w-full bg-white border border-gray-200 px-3 py-2 text-slate-800 placeholder:text-slate-400 rounded-lg text-sm font-bold outline-none focus:border-[#1D5BFF] focus:ring-2 focus:ring-[#1D5BFF]/10 transition-colors"
                />

                <textarea
                  rows={2}
                  value={faq.answer}
                  onChange={(e) => updateFaq(idx, "answer", e.target.value)}
                  placeholder="Escribe la respuesta clara para los clientes..."
                  className="w-full bg-white border border-gray-200 px-3 py-2 text-slate-600 placeholder:text-slate-400 rounded-lg text-xs outline-none focus:border-[#1D5BFF] focus:ring-2 focus:ring-[#1D5BFF]/10 transition-colors resize-none"
                />
              </div>
            ))}
          </div>

          <div className="flex justify-end pt-3">
            <button
              onClick={() => handleSave("faqs")}
              disabled={isPending}
              className={saveButtonClass}
            >
              {isPending ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" /> Guardando...
                </>
              ) : (
                <>
                  <Save className="w-4 h-4" /> Guardar Preguntas Frecuentes
                </>
              )}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
