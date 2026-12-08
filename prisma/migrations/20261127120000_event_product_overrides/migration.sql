-- Categorías propias y etiquetas de categorías por evento.
ALTER TABLE "events" ADD COLUMN "customCategories" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];
ALTER TABLE "events" ADD COLUMN "categoryLabels" JSONB;

-- Nombre y descripción propios de cada producto dentro del evento.
ALTER TABLE "event_products" ADD COLUMN "customName" TEXT;
ALTER TABLE "event_products" ADD COLUMN "customDescription" TEXT;
