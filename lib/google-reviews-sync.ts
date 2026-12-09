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
// ============================================================

import { prisma } from "@/lib/prisma";
import { revalidatePath } from "next/cache";
import { SAMPLE_REVIEWS, fetchSerpApiReviews } from "@/lib/google-reviews";

export type SyncReviewsResult =
  | { success: true; count: number; source: "google" | "fallback" }
  | { success: false; error: string };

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
    return { success: true, count: created, source: "fallback" };
  }

  try {
    const google = await fetchSerpApiReviews(apiKey, { limit: 20, minRating: 0 });

    if (google.reviews.length === 0) {
      return {
        success: false,
        error:
          "SerpAPI respondió sin reseñas. Revisa que el Place ID tenga opiniones públicas.",
      };
    }

    let imported = 0;
    for (const review of google.reviews) {
      const existing = await prisma.googleReview.findFirst({
        where: { author: review.author, text: review.text },
      });

      if (!existing) {
        await prisma.googleReview.create({
          data: {
            author: review.author,
            photo: review.photo,
            rating: review.rating,
            text: review.text,
            time: review.time,
            link: review.link,
            isPinned: false,
            // Oculta automáticamente reseñas de menos de 4 estrellas.
            isHidden: review.rating < 4,
          },
        });
        imported++;
      }
    }

    revalidateReviewViews();
    return { success: true, count: imported, source: "google" };
  } catch (error: unknown) {
    // Se propaga el detalle (p. ej. "SerpAPI 401: Invalid API key") al panel.
    return {
      success: false,
      error: (error as Error)?.message || "Error conectando con SerpAPI",
    };
  }
}
