// lib/google-reviews.ts
// ============================================================
// Reseñas de Google (SerpAPI) — fuente única de verdad.
//
// Centraliza:
//  - el Place ID del negocio (configurable con GOOGLE_PLACE_ID);
//  - la llamada a SerpAPI con timeout y errores legibles;
//  - la normalización de cada reseña (texto sin HTML, avatar, enlace);
//  - las reseñas de ejemplo que ya usaba el panel admin como respaldo.
//
// Lo consumen app/api/reviews/route.ts (web pública) y
// app/actions/cms.ts (sincronización manual desde el panel).
// ============================================================

/** Place ID del hotel. Se puede sobreescribir con GOOGLE_PLACE_ID. */
export const DEFAULT_GOOGLE_PLACE_ID = "ChIJryx-QGtpXZER1zcM8A4mH0g";

export interface NormalizedReview {
  externalId: string | null;
  author: string;
  photo: string | null;
  rating: number;
  text: string;
  time: string;
  publishedAt: string | null;
  link: string;
}

export interface GoogleReviewsResult {
  reviews: NormalizedReview[];
  rating: number | null;
  total: number | null;
}

/**
 * Reseñas de ejemplo (contenido propio, no de Google). Se usan como
 * respaldo cuando no hay reseñas en la base ni SerpAPI está disponible,
 * para que la web no muestre una sección vacía.
 */
export const SAMPLE_REVIEWS: NormalizedReview[] = [
  {
    externalId: null,
    author: "Carlos Morales",
    photo: null,
    rating: 5,
    text: "Una experiencia inigualable frente al Lago Titicaca. La acústica y la atención del personal fueron de primer nivel.",
    time: "Hace 1 semana",
    publishedAt: null,
    link: "",
  },
  {
    externalId: null,
    author: "Mariana Delgado",
    photo: null,
    rating: 5,
    text: "La organización y el acceso con código QR fue súper rápido. La gastronomía del hotel complementa a la perfección cualquier velada.",
    time: "Hace 2 semanas",
    publishedAt: null,
    link: "",
  },
  {
    externalId: null,
    author: "Fernando Quispe",
    photo: null,
    rating: 5,
    text: "Instalaciones impecables y vista panorámica inmejorable. Definitivamente el mejor centro de eventos de Puno.",
    time: "Hace 1 mes",
    publishedAt: null,
    link: "",
  },
];

export function getGooglePlaceId(): string {
  return (process.env.GOOGLE_PLACE_ID || "").trim() || DEFAULT_GOOGLE_PLACE_ID;
}

/** Enlace público a las reseñas del negocio en Google Maps. */
export function getGoogleReviewsLink(placeId = getGooglePlaceId()): string {
  return `https://search.google.com/local/reviews?placeid=${placeId}`;
}

/** Avatar generado para reseñas sin foto. */
export function avatarFor(author: string): string {
  return `https://ui-avatars.com/api/?name=${encodeURIComponent(
    author || "G"
  )}&background=0F4C81&color=fff`;
}

/** Quita etiquetas HTML y normaliza entidades típicas de los snippets de Google. */
export function cleanReviewText(raw: unknown): string {
  return String(raw ?? "")
    .replace(/<br\s*\/?>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/\s+/g, " ")
    .trim();
}

function toNumber(value: unknown): number | null {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

/** Normaliza una reseña cruda de SerpAPI (engine=google_maps_reviews). */
export function mapSerpApiReview(raw: any, placeId = getGooglePlaceId()): NormalizedReview | null {
  const author = String(raw?.user?.name || raw?.author || "Huésped").trim() || "Huésped";
  const text = cleanReviewText(raw?.snippet ?? raw?.text ?? raw?.extracted_snippet?.original);
  const rating = toNumber(raw?.rating);

  // Sin calificación no hay reseña válida. El texto vacío SÍ es válido:
  // Google devuelve reseñas solo-estrellas que antes se descartaban.
  if (rating === null) return null;

  const externalId =
    String(raw?.review_id || raw?.reviewId || "").trim() || null;

  // `iso_date` es la fecha real de publicación (estable); `date` es relativa
  // y cambia con el tiempo. Se prefiere la ISO siempre.
  const publishedRaw =
    raw?.iso_date ?? raw?.isoDate ?? raw?.date_iso8601 ?? null;
  const publishedDate = publishedRaw ? new Date(String(publishedRaw)) : null;
  const publishedAt =
    publishedDate && !Number.isNaN(publishedDate.getTime())
      ? publishedDate.toISOString()
      : null;

  return {
    externalId,
    author,
    photo: raw?.user?.thumbnail || raw?.thumbnail || null,
    rating,
    text,
    time: String(raw?.date || raw?.relative_date || "Reciente"),
    publishedAt,
    link: String(raw?.link || getGoogleReviewsLink(placeId)),
  };
}

/**
 * Consulta SerpAPI. Lanza un Error con detalle cuando la API rechaza
 * la petición (por ejemplo 401 por API key inválida).
 *
 * Pagina con `next_page_token` hasta juntar `limit` reseñas que pasen el
 * filtro `minRating` o agotar `maxPages`. SerpAPI devuelve 10 por página.
 */
export async function fetchSerpApiReviews(
  apiKey: string,
  options: {
    timeoutMs?: number;
    placeId?: string;
    minRating?: number;
    limit?: number;
    maxPages?: number;
  } = {}
): Promise<GoogleReviewsResult> {
  const {
    timeoutMs = 8000,
    placeId = getGooglePlaceId(),
    minRating = 4,
    limit = 8,
    maxPages = 3,
  } = options;

  const collected: NormalizedReview[] = [];
  const seen = new Set<string>();
  let rating: number | null = null;
  let total: number | null = null;
  let nextPageToken: string | undefined;

  for (let page = 0; page < maxPages && collected.length < limit; page++) {
    const url = new URL("https://serpapi.com/search.json");
    url.searchParams.set("engine", "google_maps_reviews");
    url.searchParams.set("place_id", placeId);
    url.searchParams.set("sort_by", "newestFirst");
    url.searchParams.set("hl", "es");
    url.searchParams.set("api_key", apiKey);
    if (nextPageToken) url.searchParams.set("next_page_token", nextPageToken);

    const response = await fetch(url, {
      cache: "no-store",
      signal: AbortSignal.timeout(timeoutMs),
    });

    const bodyText = await response.text();
    let data: any = {};
    try {
      data = bodyText ? JSON.parse(bodyText) : {};
    } catch {
      // Respuesta no JSON: se reporta abajo con el status HTTP.
    }

    if (!response.ok || data?.error) {
      const detail = data?.error || bodyText.slice(0, 200) || "respuesta vacía";
      // La primera página es crítica; si falla una posterior, se devuelve
      // lo ya recopilado para no perder la sincronización completa.
      if (page === 0) {
        throw new Error(`SerpAPI ${response.status}: ${detail}`);
      }
      console.warn(
        `[google-reviews] Paginación detenida en la página ${page + 1}:`,
        detail
      );
      break;
    }

    if (page === 0) {
      rating = toNumber(data.place_info?.rating);
      total = toNumber(data.place_info?.reviews);
    }

    for (const raw of Array.isArray(data.reviews) ? data.reviews : []) {
      const review = mapSerpApiReview(raw, placeId);
      if (!review || review.rating < minRating) continue;

      const key =
        review.externalId ||
        `${review.author}|${review.text}|${review.publishedAt ?? review.time}`;
      if (seen.has(key)) continue;
      seen.add(key);
      collected.push(review);

      if (collected.length >= limit) break;
    }

    nextPageToken = data?.serpapi_pagination?.next_page_token;
    if (!nextPageToken) break;
  }

  return {
    reviews: collected.slice(0, limit),
    rating,
    total,
  };
}
