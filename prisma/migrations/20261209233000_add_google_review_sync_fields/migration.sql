-- Migration: google_review_sync_fields
-- Añade identificador externo de SerpAPI y fecha real de publicación
-- para poder hacer upsert y ordenar por la reseña más reciente.

ALTER TABLE "google_reviews"
  ADD COLUMN IF NOT EXISTS "externalId" TEXT,
  ADD COLUMN IF NOT EXISTS "publishedAt" TIMESTAMP(3);

-- Un review_id de Google es único: evita duplicados al re-sincronizar.
CREATE UNIQUE INDEX IF NOT EXISTS "google_reviews_externalId_key"
  ON "google_reviews"("externalId");

-- Orden público: visibles primero, por fecha real descendente.
CREATE INDEX IF NOT EXISTS "google_reviews_isHidden_publishedAt_idx"
  ON "google_reviews"("isHidden", "publishedAt");
