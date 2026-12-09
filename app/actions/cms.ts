// app/actions/cms.ts
"use server";

import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth-guard";
import { revalidatePath } from "next/cache";
import {
  SAMPLE_REVIEWS,
  fetchSerpApiReviews,
} from "@/lib/google-reviews";

// ============================================================
// CMS — GESTIÓN DE CONTENIDOS
// ============================================================

export async function saveSiteContent(key: string, content: any) {
  const { userId } = await requireRole("SUPERADMIN");

  const result = await prisma.siteContent.upsert({
    where: { key },
    update: {
      content,
      updatedById: userId,
    },
    create: {
      key,
      content,
      updatedById: userId,
    },
  });

  revalidatePath("/");
  revalidatePath("/nosotros");
  revalidatePath("/contacto");
  revalidatePath("/galeria", "layout");
  revalidatePath("/admin/contenido");

  return { success: true, data: result };
}

export async function getSiteContent(key: string) {
  return prisma.siteContent.findUnique({
    where: { key },
  });
}

// ============================================================
// GESTIÓN DE RESEÑAS DE GOOGLE
// ============================================================

export async function toggleReviewPinned(reviewId: string, isPinned: boolean) {
  await requireRole("SUPERADMIN", "COORDINATOR");

  await prisma.googleReview.update({
    where: { id: reviewId },
    data: { isPinned },
  });

  revalidatePath("/admin/resenas");
  revalidatePath("/api/reviews");
  revalidatePath("/");
  return { success: true };
}

export async function toggleReviewHidden(reviewId: string, isHidden: boolean) {
  await requireRole("SUPERADMIN", "COORDINATOR");

  await prisma.googleReview.update({
    where: { id: reviewId },
    data: { isHidden },
  });

  revalidatePath("/admin/resenas");
  revalidatePath("/api/reviews");
  revalidatePath("/");
  return { success: true };
}

export async function createManualReview(formData: FormData) {
  await requireRole("SUPERADMIN", "COORDINATOR");

  const author = formData.get("author") as string;
  const rating = parseInt((formData.get("rating") as string) || "5", 10);
  const text = formData.get("text") as string;
  const time = (formData.get("time") as string) || "Reciente";

  if (!author || !text) {
    return { success: false, error: "Autor y comentario son obligatorios." };
  }

  await prisma.googleReview.create({
    data: {
      author,
      rating,
      text,
      time,
      isPinned: false,
      isHidden: false,
    },
  });

  revalidatePath("/admin/resenas");
  revalidatePath("/api/reviews");
  revalidatePath("/");
  return { success: true };
}

export async function syncGoogleReviewsFromApi() {
  await requireRole("SUPERADMIN", "COORDINATOR");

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

    revalidatePath("/admin/resenas");
    revalidatePath("/api/reviews");
    revalidatePath("/");
    return { success: true, count: created, source: "fallback" as const };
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

    revalidatePath("/admin/resenas");
    revalidatePath("/api/reviews");
    revalidatePath("/");
    return { success: true, count: imported, source: "google" as const };
  } catch (error: unknown) {
    // Se propaga el detalle (p. ej. "SerpAPI 401: Invalid API key") al panel.
    return {
      success: false,
      error: (error as Error)?.message || "Error conectando con SerpAPI",
    };
  }
}
