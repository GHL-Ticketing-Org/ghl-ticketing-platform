-- CreateTable
CREATE TABLE "event_capacity_logs" (
    "id" TEXT NOT NULL,
    "eventId" TEXT NOT NULL,
    "addedCapacity" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "adminId" TEXT,

    CONSTRAINT "event_capacity_logs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "event_capacity_logs_eventId_createdAt_idx" ON "event_capacity_logs"("eventId", "createdAt");

-- AddForeignKey
ALTER TABLE "event_capacity_logs" ADD CONSTRAINT "event_capacity_logs_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "events"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
