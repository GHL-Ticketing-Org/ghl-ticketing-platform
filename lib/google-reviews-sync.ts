// lib/google-reviews-sync.ts
// ============================================================
// Núcleo de sincronización de reseñas de Google (SerpAPI → BD).
//
// Vive fuera de `app/actions/cms.ts` (que es "use server") para poder
// reutilizarlo desde:
//   - la Server Action autenticada `syncGoogleReviewsFromApi()` del panel;
//   - el cron externo `app/api/cron/sync-reviews/route.ts`, que se
//     autentica con CRON_SECRET y no tiene sesión de usuario.
//
// No contiene comprobaciones de rol: cada punto de entrada es
// responsable de autorizar la llamada.
//
// Reglas de sincronización:
//   - `externalId` (review_id de Google) identifica la reseña de forma
//     estable: se hace upsert y se refrescan rating, texto, fecha y enlace.
//   - Las reseñas antiguas sin `externalId` se adoptan por autor+texto la
//     primera vez, para no duplicarlas tras la migración.
//   - Las de menos de 4★ se guardan pero quedan ocultas (isHidden=true).
//   - La nota real de Google (rating + total) se guarda en SiteContent.
// ============================================================

import { prisma } from "@/lib/prisma";
import { revalidatePath } from "next/cache";
import {
  SAMPLE_REVIEWS,
  fetchSerpApiReviews,
  getGooglePlaceId,
} from "@/lib/google-reviews";

export type SyncReviewsResult =
  | {
      success: true;
      count: number;
      created: number;
      refreshed: number;
      source: "google" | "fallback";
    }
  | { success: false; error: string };

export const GOOGLE_REVIEWS_STATS_KEY = "google_reviews_stats";

function revalidateReviewViews() {
  revalidatePath("/admin/resenas");
  revalidatePath("/api/reviews");
  revalidatePath("/");
}

export async function syncGoogleReviewsFromApi(): Promise<SyncReviewsResult> {
  const apiKey = process.env.SERPAPI_KEY?.trim();

  // Sin API key se mantienen los testimonios propios (comportamiento previo).
  if (!apiKey) {
    let created = 0;
    for (const sample of SAMPLE_REVIEWS) {
      const exists = await prisma.googleReview.findFirst({
        where: { author: sample.author, text: sample.text },
      });
      if (!exists) {
        await prisma.googleReview.create({ data: sample });
        created++;
      }
    }

    revalidateReviewViews();
    return {
      success: true,
      count: created,
      created,
      refreshed: 0,
      source: "fallback",
    };
  }

  try {
    // minRating 0: se guardan todas (también 3★) para conservar histórico;
    // la visibilidad pública se controla con isHidden.
    const google = await fetchSerpApiReviews(apiKey, {
      limit: 20,
      minRating: 0,
      maxPages: 3,
    });

    // Nota real de Google (p. ej. 4.5 con 1732 reseñas), independiente de
    // las tarjetas que se muestran en la Home.
    if (google.rating !== null || google.total !== null) {
      const content = {
        rating: google.rating,
        total: google.total,
        placeId: getGooglePlaceId(),
        syncedAt: new Date().toISOString(),
      };
      await prisma.siteContent.upsert({
        where: { key: GOOGLE_REVIEWS_STATS_KEY },
        update: { content },
        create: { key: GOOGLE_REVIEWS_STATS_KEY, content },
      });
    }

    if (google.reviews.length === 0) {
      return {
        success: false,
        error:
          "SerpAPI respondió sin reseñas. Revisa que el Place ID tenga opiniones públicas.",
      };
    }

    let created = 0;
    let refreshed = 0;

    for (const review of google.reviews) {
      const publishedAt = review.publishedAt
        ? new Date(review.publishedAt)
        : null;

      const fields = {
        author: review.author,
        photo: review.photo,
        rating: review.rating,
        text: review.text,
        time: review.time,
        link: review.link,
        publishedAt:
          publishedAt && !Number.isNaN(publishedAt.getTime())
            ? publishedAt
            : null,
        // Regla de negocio: solo 4★ y 5★ visibles en la web.
        isHidden: review.rating < 4,
      };

      // 1) Coincidencia por identificador estable de Google.
      let existing = review.externalId
        ? await prisma.googleReview.findUnique({
            where: { externalId: review.externalId },
          })
        : null;

      // 2) Reseña legada (importada antes de esta migración): se adopta por
      //    autor+texto para asignarle externalId y fecha real sin duplicarla.
      if (!existing) {
        existing = await prisma.googleReview.findFirst({
          where: { author: review.author, text: review.text },
        });
      }

      if (existing) {
        await prisma.googleReview.update({
          where: { id: existing.id },
          data: {
            ...fields,
            externalId: existing.externalId ?? review.externalId,
          },
        });
        refreshed++;
      } else {
        await prisma.googleReview.create({
          data: {
            ...fields,
            externalId: review.externalId,
            isPinned: false,
          },
        });
        created++;
      }
    }

    revalidateReviewViews();
    return {
      success: true,
      count: created + refreshed,
      created,
      refreshed,
      source: "google",
    };
  } catch (error: unknown) {
    // Se propaga el detalle (p. ej. "SerpAPI 401: Invalid API key") al panel.
    return {
      success: false,
      error: (error as Error)?.message || "Error conectando con SerpAPI",
    };
  }
}
