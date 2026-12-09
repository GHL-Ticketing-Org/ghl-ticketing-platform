// app/api/reviews/route.ts
// ============================================================
// Reseñas para la web pública.
//
// Orden de resolución:
//   1. Reseñas guardadas en la base (las fijadas primero).
//   2. SerpAPI (Google Maps) si SERPAPI_KEY es válida.
//   3. Testimonios propios (SAMPLE_REVIEWS) para no dejar la sección vacía.
//
// El campo `source` permite distinguir el origen ("database" | "google" |
// "fallback" | "empty") y se usa en la home para no atribuir a Google Maps
// los testimonios propios.
// ============================================================

import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { GOOGLE_REVIEWS_STATS_KEY } from "@/lib/google-reviews-sync";
import {
  SAMPLE_REVIEWS,
  avatarFor,
  fetchSerpApiReviews,
  getGoogleReviewsLink,
} from "@/lib/google-reviews";

export const dynamic = "force-dynamic";

const NO_STORE = { "Cache-Control": "no-store, max-age=0" };

function averageRating(reviews: { rating: number }[]): number {
  if (reviews.length === 0) return 0;
  return Number(
    (reviews.reduce((sum, r) => sum + r.rating, 0) / reviews.length).toFixed(1)
  );
}

export async function GET() {
  try {
    // ── 1. Reseñas almacenadas ───────────────────────────────
    const [dbReviews, dbTotal, stats] = await Promise.all([
      prisma.googleReview.findMany({
        where: { isHidden: false },
        // Más recientes por fecha real de Google, no por fecha de importación.
        orderBy: [
          { isPinned: "desc" },
          { publishedAt: { sort: "desc", nulls: "last" } },
          { createdAt: "desc" },
        ],
        take: 10,
      }),
      prisma.googleReview.count({ where: { isHidden: false } }),
      prisma.siteContent.findUnique({
        where: { key: GOOGLE_REVIEWS_STATS_KEY },
      }),
    ]);

    const statsContent =
      stats &&
      stats.content &&
      typeof stats.content === "object" &&
      !Array.isArray(stats.content)
        ? (stats.content as { rating?: unknown; total?: unknown })
        : null;

    const googleRating =
      typeof statsContent?.rating === "number" ? statsContent.rating : null;
    const googleTotal =
      typeof statsContent?.total === "number" ? statsContent.total : null;

    if (dbReviews.length > 0) {
      return NextResponse.json(
        {
          // Nota real de Google (4.5) si el sync ya la guardó; si no, promedio
          // de las tarjetas disponibles.
          rating: googleRating ?? averageRating(dbReviews),
          total: googleTotal ?? dbTotal,
          visibleTotal: dbTotal,
          source: "database",
          reviews: dbReviews.map((r) => ({
            id: r.id,
            externalId: r.externalId,
            author: r.author,
            photo: r.photo || avatarFor(r.author),
            rating: r.rating,
            text: r.text,
            time: r.time || "Reciente",
            publishedAt: r.publishedAt?.toISOString() ?? null,
            isPinned: r.isPinned,
            link: r.link || getGoogleReviewsLink(),
          })),
        },
        { headers: NO_STORE }
      );
    }

    // ── 2. SerpAPI (Google Maps) ─────────────────────────────
    const apiKey = process.env.SERPAPI_KEY?.trim();
    if (!apiKey) {
      console.warn(
        "[reviews] SERPAPI_KEY no está configurada: se usan testimonios propios."
      );
    } else {
      try {
        const google = await fetchSerpApiReviews(apiKey);
        if (google.reviews.length > 0) {
          return NextResponse.json(
            {
              rating: google.rating ?? averageRating(google.reviews),
              total: google.total ?? google.reviews.length,
              source: "google",
              reviews: google.reviews,
            },
            { headers: NO_STORE }
          );
        }
        console.warn(
          "[reviews] SerpAPI respondió sin reseñas visibles (¿Place ID sin opiniones?)."
        );
      } catch (apiError: unknown) {
        // Causa más habitual: SERPAPI_KEY inválida o sin cuota (HTTP 401/429).
        console.error(
          "[reviews] SerpAPI falló:",
          (apiError as Error)?.message || apiError
        );
      }
    }

    // ── 3. Testimonios propios (la sección nunca queda vacía) ─
    if (process.env.GOOGLE_REVIEWS_ALLOW_SAMPLES !== "false") {
      const reviews = SAMPLE_REVIEWS.map((review) => ({
        ...review,
        photo: review.photo || avatarFor(review.author),
        link: review.link || getGoogleReviewsLink(),
      }));

      return NextResponse.json(
        {
          rating: averageRating(reviews),
          total: reviews.length,
          source: "fallback",
          reviews,
        },
        { headers: NO_STORE }
      );
    }

    return NextResponse.json(
      { rating: null, total: 0, source: "empty", reviews: [] },
      { headers: NO_STORE }
    );
  } catch (error: unknown) {
    console.error(
      "[reviews] Error al cargar reseñas:",
      (error as Error)?.message || error
    );
    return NextResponse.json(
      { error: "Error al cargar reseñas" },
      { status: 500, headers: NO_STORE }
    );
  }
}
