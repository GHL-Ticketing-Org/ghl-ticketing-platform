-- Regla "Reservar y pagar en el evento"
ALTER TABLE "events"
  ADD COLUMN "allowPayAtEvent" BOOLEAN NOT NULL DEFAULT false;

-- Inventario por categoría / estación del evento
CREATE TABLE "event_inventory" (
  "id" TEXT NOT NULL,
  "eventId" TEXT NOT NULL,
  "category" TEXT NOT NULL,
  "stock" INTEGER NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "event_inventory_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "event_inventory_eventId_category_key"
  ON "event_inventory"("eventId", "category");

CREATE INDEX "event_inventory_eventId_idx"
  ON "event_inventory"("eventId");

ALTER TABLE "event_inventory"
  ADD CONSTRAINT "event_inventory_eventId_fkey"
  FOREIGN KEY ("eventId") REFERENCES "events"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;
