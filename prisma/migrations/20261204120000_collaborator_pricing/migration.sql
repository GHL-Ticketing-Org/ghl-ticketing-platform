-- Precios exclusivos para colaboradores.
-- Event.collaboratorCode: llave que desbloquea zonas/ítems exclusivos.
ALTER TABLE "events" ADD COLUMN "collaboratorCode" TEXT;

-- Zonas exclusivas y su precio especial.
ALTER TABLE "event_zones" ADD COLUMN "isCollaboratorOnly" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "event_zones" ADD COLUMN "collaboratorPrice" DECIMAL(10,2);

-- Precio de colaborador para consumos/ítems.
ALTER TABLE "event_products" ADD COLUMN "collaboratorPrice" DECIMAL(10,2);

-- Marca y código usado en la orden.
ALTER TABLE "orders" ADD COLUMN "isCollaboratorOrder" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "orders" ADD COLUMN "appliedCode" TEXT;

-- Auditoría del código aplicado por orden.
CREATE TABLE "applied_codes" (
    "id" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "eventId" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "applied_codes_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "applied_codes_orderId_idx" ON "applied_codes"("orderId");
CREATE INDEX "applied_codes_eventId_idx" ON "applied_codes"("eventId");

ALTER TABLE "applied_codes" ADD CONSTRAINT "applied_codes_orderId_fkey"
    FOREIGN KEY ("orderId") REFERENCES "orders"("id") ON DELETE CASCADE ON UPDATE CASCADE;
