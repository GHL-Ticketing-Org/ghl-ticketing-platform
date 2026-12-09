// app/actions/cms.ts
"use server";

import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth-guard";
import { revalidatePath } from "next/cache";
import { syncGoogleReviewsFromApi as syncGoogleReviewsCore } from "@/lib/google-reviews-sync";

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
  // La autorización vive aquí: el núcleo compartido no valida sesión.
  await requireRole("SUPERADMIN", "COORDINATOR");
  return syncGoogleReviewsCore();
}
