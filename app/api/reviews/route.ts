// app/api/reviews/route.ts
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    // 1. Consultar reseñas activas (no ocultas) en la base de datos
    // Las que tienen isPinned = true salen primero
    const dbReviews = await prisma.googleReview.findMany({
      where: { isHidden: false },
      orderBy: [
        { isPinned: "desc" },
        { createdAt: "desc" },
      ],
      take: 10,
    });

    if (dbReviews.length > 0) {
      const avgRating =
        dbReviews.reduce((sum, r) => sum + r.rating, 0) / dbReviews.length;

      return NextResponse.json({
        rating: Number(avgRating.toFixed(1)),
        total: dbReviews.length,
        reviews: dbReviews.map((r) => ({
          id: r.id,
          author: r.author,
          photo:
            r.photo ||
            `https://ui-avatars.com/api/?name=${encodeURIComponent(
              r.author || "G"
            )}&background=0F4C81&color=fff`,
          rating: r.rating,
          text: r.text,
          time: r.time || "Reciente",
          isPinned: r.isPinned,
          link:
            r.link ||
            "https://search.google.com/local/reviews?placeid=ChIJryx-QGtpXZER1zcM8A4mH0g",
        })),
      });
    }

    // 2. Si no hay en DB, fallback a SerpApi si está configurado
    const apiKey = process.env.SERPAPI_KEY;
    if (apiKey) {
      const placeId = "ChIJryx-QGtpXZER1zcM8A4mH0g";
      const url = `https://serpapi.com/search.json?engine=google_maps_reviews&place_id=${placeId}&sort_by=newestFirst&hl=es&api_key=${apiKey}`;
      const response = await fetch(url, { next: { revalidate: 3600 } });
      if (response.ok) {
        const data = await response.json();
        const reviews = (data.reviews || [])
          .filter((r: any) => r.rating >= 4 && r.snippet && r.snippet.length > 10)
          .slice(0, 8)
          .map((r: any) => ({
            author: r.user?.name || "Huésped",
            photo:
              r.user?.thumbnail ||
              `https://ui-avatars.com/api/?name=${encodeURIComponent(
                r.user?.name || "G"
              )}&background=0F4C81&color=fff`,
            rating: r.rating,
            text: r.snippet,
            time: r.date || "Reciente",
            link:
              r.link ||
              "https://search.google.com/local/reviews?placeid=ChIJryx-QGtpXZER1zcM8A4mH0g",
          }));

        return NextResponse.json({
          rating: data.place_info?.rating || 4.8,
          total: data.place_info?.reviews || 100,
          reviews,
        });
      }
    }

    return NextResponse.json({
      rating: 4.9,
      total: 50,
      reviews: [],
    });
  } catch (error: any) {
    console.error("Error reviews route:", error.message);
    return NextResponse.json({ error: "Error al cargar reseñas" }, { status: 500 });
  }
}
