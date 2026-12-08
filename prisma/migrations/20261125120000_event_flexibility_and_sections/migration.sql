-- Migration: event_flexibility_and_sections
-- Eventos recurrentes / de múltiples días y categorías de productos por evento.

ALTER TABLE "events"
  ADD COLUMN IF NOT EXISTS "isRecurring" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "recurringDays" TEXT,
  ADD COLUMN IF NOT EXISTS "startTime" TEXT,
  ADD COLUMN IF NOT EXISTS "endTime" TEXT;

ALTER TABLE "event_products"
  ADD COLUMN IF NOT EXISTS "section" TEXT;
