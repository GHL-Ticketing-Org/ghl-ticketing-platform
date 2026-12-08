// lib/galeria-feed.ts
// ============================================================
// Definiciones compartidas del "Feed Visual" (CMS + rutas públicas).
// Se guarda en SiteContent con la clave `home_feed`:
//   { items: [{ url, category, caption }] }
// ============================================================

export const HOME_FEED_KEY = "home_feed";
export const GALERIA_FEED_BUCKET = "galeria-feed";

export const GALERIA_CATEGORIES = [
  {
    slug: "conciertos",
    label: "Conciertos",
    description: "Música en vivo",
    emptyMessage:
      "Aún estamos preparando nuestro feed de Conciertos. ¡Vuelve pronto!",
  },
  {
    slug: "gastronomia",
    label: "Gastronomía",
    description: "Sabores de autor",
    emptyMessage:
      "Aún estamos preparando nuestro feed de Gastronomía. ¡Vuelve pronto!",
  },
  {
    slug: "talleres",
    label: "Talleres",
    description: "Aprende y crea",
    emptyMessage:
      "Aún estamos preparando nuestro feed de Talleres. ¡Vuelve pronto!",
  },
  {
    slug: "fiestas",
    label: "Fiestas",
    description: "Celebra con nosotros",
    emptyMessage:
      "Aún estamos preparando nuestro feed de Fiestas. ¡Vuelve pronto!",
  },
] as const;

export type GaleriaCategoria = (typeof GALERIA_CATEGORIES)[number];
export type GaleriaCategoriaSlug = GaleriaCategoria["slug"];

export interface GaleriaFeedItem {
  url: string;
  category: GaleriaCategoriaSlug;
  caption: string;
}

/** Normaliza texto para comparar slugs sin depender de tildes/mayúsculas. */
function normalizeText(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toLowerCase();
}

export function getGaleriaCategoria(
  value: string
): GaleriaCategoria | null {
  const slug = normalizeText(value);
  return GALERIA_CATEGORIES.find((category) => category.slug === slug) ?? null;
}

export function normalizeGaleriaCategoria(
  value: unknown
): GaleriaCategoriaSlug | null {
  if (typeof value !== "string") return null;
  return getGaleriaCategoria(value)?.slug ?? null;
}

/**
 * Lee de forma segura el JSON guardado en SiteContent. Ignora entradas
 * corruptas para que una edición manual no rompa la galería pública.
 */
export function parseGaleriaFeed(content: unknown): GaleriaFeedItem[] {
  if (!content || typeof content !== "object" || Array.isArray(content)) {
    return [];
  }

  const rawItems = (content as { items?: unknown }).items;
  if (!Array.isArray(rawItems)) return [];

  const items: GaleriaFeedItem[] = [];

  for (const rawItem of rawItems) {
    if (!rawItem || typeof rawItem !== "object" || Array.isArray(rawItem)) {
      continue;
    }

    const record = rawItem as Record<string, unknown>;
    const url = typeof record.url === "string" ? record.url.trim() : "";
    const category = normalizeGaleriaCategoria(record.category);
    const caption =
      typeof record.caption === "string" ? record.caption.trim() : "";

    if (!url || !category) continue;

    items.push({ url, category, caption });
  }

  return items;
}
