-- Fecha/hora de Lima legible en el historial de ampliaciones de aforo.
ALTER TABLE "event_capacity_logs" ADD COLUMN "createdAtLima" TEXT;

-- CreateTable
CREATE TABLE "inventory_logs" (
    "id" TEXT NOT NULL,
    "eventId" TEXT NOT NULL,
    "targetType" TEXT NOT NULL,
    "category" TEXT,
    "productId" TEXT,
    "catalogItemId" TEXT,
    "addedStock" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAtLima" TEXT,
    "adminId" TEXT,

    CONSTRAINT "inventory_logs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "inventory_logs_eventId_createdAt_idx" ON "inventory_logs"("eventId", "createdAt");

-- AddForeignKey
ALTER TABLE "inventory_logs" ADD CONSTRAINT "inventory_logs_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "events"("id") ON DELETE CASCADE ON UPDATE CASCADE;
