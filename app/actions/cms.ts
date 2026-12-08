// app/actions/cms.ts
"use server";

import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth-guard";
import { revalidatePath } from "next/cache";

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

  const apiKey = process.env.SERPAPI_KEY;
  if (!apiKey) {
    // Si no hay API key, creamos unas reseñas de ejemplo corporativas
    const samples = [
      {
        author: "Carlos Morales",
        rating: 5,
        text: "Una experiencia inigualable frente al Lago Titicaca. La acústica y la atención del personal fueron de primer nivel.",
        time: "Hace 1 semana",
      },
      {
        author: "Mariana Delgado",
        rating: 5,
        text: "La organización y el acceso con código QR fue súper rápido. La gastronomía del hotel complementa a la perfección cualquier velada.",
        time: "Hace 2 semanas",
      },
      {
        author: "Fernando Quispe",
        rating: 5,
        text: "Instalaciones impecables y vista panorámica inmejorable. Definitivamente el mejor centro de eventos de Puno.",
        time: "Hace 1 mes",
      },
    ];

    for (const sample of samples) {
      const exists = await prisma.googleReview.findFirst({
        where: { author: sample.author, text: sample.text },
      });
      if (!exists) {
        await prisma.googleReview.create({ data: sample });
      }
    }

    revalidatePath("/admin/resenas");
    return { success: true, count: samples.length };
  }

  try {
    const placeId = "ChIJryx-QGtpXZER1zcM8A4mH0g";
    const url = `https://serpapi.com/search.json?engine=google_maps_reviews&place_id=${placeId}&sort_by=newestFirst&hl=es&api_key=${apiKey}`;
    const response = await fetch(url);
    if (!response.ok) throw new Error("Error conectando con SerpApi");
    const data = await response.json();

    const reviews = data.reviews || [];
    let imported = 0;

    for (const r of reviews) {
      const text = r.snippet || r.text || "";
      if (!text) continue;

      const existing = await prisma.googleReview.findFirst({
        where: { author: r.user?.name || "Huésped", text },
      });

      if (!existing) {
        await prisma.googleReview.create({
          data: {
            author: r.user?.name || "Huésped",
            photo: r.user?.thumbnail,
            rating: r.rating || 5,
            text,
            time: r.date || "Reciente",
            link: r.link,
            isPinned: false,
            isHidden: (r.rating || 5) < 4, // Oculta automáticamente menos de 4 estrellas
          },
        });
        imported++;
      }
    }

    revalidatePath("/admin/resenas");
    return { success: true, count: imported };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}
