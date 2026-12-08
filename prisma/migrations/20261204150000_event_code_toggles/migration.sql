-- Migration: event_code_toggles
-- Interruptores independientes para el código de colaborador y el código
-- de descuento público. Si están en false, el checkout no los muestra ni
-- los procesa, aunque exista un código guardado.

ALTER TABLE "events"
  ADD COLUMN IF NOT EXISTS "hasCollaboratorCode" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "hasPublicDiscountCode" BOOLEAN NOT NULL DEFAULT false;

-- Compatibilidad: los eventos que ya tenían un código configurado siguen
-- activos hasta que el administrador los desactive desde el formulario.
UPDATE "events"
SET "hasCollaboratorCode" = true
WHERE "collaboratorCode" IS NOT NULL
  AND btrim("collaboratorCode") <> '';

UPDATE "events"
SET "hasPublicDiscountCode" = true
WHERE "discountCode" IS NOT NULL
  AND btrim("discountCode") <> '';
