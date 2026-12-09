// app/api/cron/sync-reviews/route.ts
// ============================================================
// CRON JOB — SINCRONIZACIÓN DE RESEÑAS DE GOOGLE (SerpAPI → BD)
//
// Pensado para un scheduler externo (p. ej. cron-job.org cada 12 h),
// porque Vercel Hobby no permite crons tan frecuentes.
//
// Seguridad: exige `Authorization: Bearer <CRON_SECRET>`.
//
// Uso manual:
//   curl -H "Authorization: Bearer $CRON_SECRET" \
//        https://tu-dominio.com/api/cron/sync-reviews
// ============================================================

import { NextResponse } from "next/server";
import { syncGoogleReviewsFromApi } from "@/lib/google-reviews-sync";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

function isAuthorized(req: Request): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;
  return req.headers.get("authorization") === `Bearer ${secret}`;
}

async function handle(req: Request) {
  if (!isAuthorized(req)) {
    return NextResponse.json(
      { success: false, error: "Unauthorized" },
      { status: 401, headers: { "Cache-Control": "no-store" } }
    );
  }

  try {
    const result = await syncGoogleReviewsFromApi();

    if (!result.success) {
      return NextResponse.json(
        { success: false, updated: 0, error: result.error },
        { status: 502, headers: { "Cache-Control": "no-store" } }
      );
    }

    return NextResponse.json(
      {
        success: true,
        updated: result.count,
        created: result.created,
        refreshed: result.refreshed,
        source: result.source,
        timestamp: new Date().toISOString(),
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (error: unknown) {
    console.error(
      "[cron/sync-reviews] Error crítico:",
      (error as Error)?.message || error
    );
    return NextResponse.json(
      {
        success: false,
        updated: 0,
        error: (error as Error)?.message || "Error sincronizando reseñas",
      },
      { status: 500, headers: { "Cache-Control": "no-store" } }
    );
  }
}

export async function GET(req: Request) {
  return handle(req);
}

export async function POST(req: Request) {
  return handle(req);
}
