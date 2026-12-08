-- Migration: add_event_prefix
-- El baseline init_ticketing estaba desactualizado: esta migracion
-- sincroniza el esquema completo de ticketing y agrega events.prefix.

-- CreateEnum
CREATE TYPE "ProductCategory" AS ENUM ('ENTRADA', 'FONDO', 'POSTRE', 'BEBIDA', 'COCTEL', 'SNACK', 'ADDON', 'ESTACION_FONDOS', 'ESTACION_POSTRES', 'ESTACION_PACHAMANCA', 'ESTACION_BEBIDAS');

-- CreateEnum
CREATE TYPE "EventType" AS ENUM ('CONCIERTO', 'BUFFET', 'KERMES', 'CORPORATIVO', 'FIESTA', 'TEATRO', 'EXPERIENCIA');

-- CreateEnum
CREATE TYPE "AccessModel" AS ENUM ('TICKETED', 'FREE_ENTRY', 'RESERVATION');

-- CreateEnum
CREATE TYPE "ScanType" AS ENUM ('SECURITY', 'WAITER');

-- CreateEnum
CREATE TYPE "SyncStatus" AS ENUM ('PENDING', 'SYNCED', 'FAILED');

-- AlterEnum
ALTER TYPE "OrderItemType" ADD VALUE 'PRODUCT';

-- AlterEnum
ALTER TYPE "RoleName" ADD VALUE 'WAITER';

-- DropForeignKey
ALTER TABLE "event_addons" DROP CONSTRAINT "event_addons_eventId_fkey";

-- DropForeignKey
ALTER TABLE "order_items" DROP CONSTRAINT "order_items_addOnId_fkey";

-- AlterTable
ALTER TABLE "event_zones" ADD COLUMN     "includedItems" JSONB,
ADD COLUMN     "presaleEndsAt" TIMESTAMP(3),
ADD COLUMN     "presalePrice" DECIMAL(10,2),
ADD COLUMN     "prices" JSONB,
ADD COLUMN     "type" TEXT NOT NULL DEFAULT 'ZONA';

-- AlterTable
ALTER TABLE "events" DROP COLUMN "venueName",
ADD COLUMN     "accessModel" "AccessModel" NOT NULL DEFAULT 'TICKETED',
ADD COLUMN     "artistImage" TEXT,
ADD COLUMN     "artists" TEXT,
ADD COLUMN     "badge" TEXT,
ADD COLUMN     "bannerImage" TEXT,
ADD COLUMN     "doorsOpen" TEXT,
ADD COLUMN     "earlyPassInfo" TEXT,
ADD COLUMN     "earlyPassPrice" DOUBLE PRECISION,
ADD COLUMN     "experienceIncludes" TEXT,
ADD COLUMN     "faqs" JSONB,
ADD COLUMN     "galleryImages" TEXT[],
ADD COLUMN     "isMaintenanceMode" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "lastReportSentAt" TIMESTAMP(3),
ADD COLUMN     "locationDetails" TEXT,
ADD COLUMN     "maxTicketsPerPerson" INTEGER,
ADD COLUMN     "menuDetails" TEXT,
ADD COLUMN     "menuPdfUrl" TEXT,
ADD COLUMN     "minAge" INTEGER,
ADD COLUMN     "organizerInfo" TEXT,
ADD COLUMN     "paymentInfo" TEXT,
ADD COLUMN     "phaseInfo" TEXT,
ADD COLUMN     "posterImage" TEXT,
ADD COLUMN     "prefix" TEXT,
ADD COLUMN     "promoText" TEXT,
ADD COLUMN     "refundPolicy" TEXT,
ADD COLUMN     "rulesText" TEXT,
ADD COLUMN     "scanEndTime" TIMESTAMP(3),
ADD COLUMN     "scanStartTime" TIMESTAMP(3),
ADD COLUMN     "seatingMapImage" TEXT,
ADD COLUMN     "showTime" TEXT,
ADD COLUMN     "spotifyPlaylistUrl" TEXT,
ADD COLUMN     "termsAndConditions" TEXT,
ADD COLUMN     "termsText" TEXT,
ADD COLUMN     "type" "EventType" NOT NULL DEFAULT 'CONCIERTO',
ADD COLUMN     "venueId" TEXT;

-- AlterTable
ALTER TABLE "order_items" DROP COLUMN "addOnId",
ADD COLUMN     "deliveredQuantity" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "productId" TEXT;

-- AlterTable
ALTER TABLE "orders" ADD COLUMN     "accountingValidatedAt" TIMESTAMP(3),
ADD COLUMN     "idempotencyKey" TEXT,
ADD COLUMN     "paymentValidatedAt" TIMESTAMP(3),
ADD COLUMN     "refundedAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "tickets" DROP COLUMN "scannedBy",
ADD COLUMN     "scanType" "ScanType",
ADD COLUMN     "scannedById" TEXT;

-- DropTable
DROP TABLE "event_addons";

-- CreateTable
CREATE TABLE "venues" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "capacity" INTEGER NOT NULL,
    "description" TEXT,
    "referenceImages" TEXT[],
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "venues_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "catalog_items" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "category" "ProductCategory" NOT NULL,
    "basePrice" DECIMAL(10,2) NOT NULL,
    "imageUrl" TEXT,
    "description" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "catalog_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "event_products" (
    "id" TEXT NOT NULL,
    "eventId" TEXT NOT NULL,
    "catalogItemId" TEXT NOT NULL,
    "customPrice" DECIMAL(10,2) NOT NULL,
    "stock" INTEGER,
    "isIncluded" BOOLEAN NOT NULL DEFAULT false,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "event_products_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "delivery_logs" (
    "id" TEXT NOT NULL,
    "orderItemId" TEXT NOT NULL,
    "waiterId" TEXT NOT NULL,
    "quantityDelivered" INTEGER NOT NULL,
    "deliveredAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "delivery_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sheet_sync_queue" (
    "id" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "payload" JSONB NOT NULL,
    "status" "SyncStatus" NOT NULL DEFAULT 'PENDING',
    "retries" INTEGER NOT NULL DEFAULT 0,
    "lastError" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "sheet_sync_queue_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "site_content" (
    "id" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "content" JSONB NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "updatedById" TEXT,

    CONSTRAINT "site_content_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "google_reviews" (
    "id" TEXT NOT NULL,
    "author" TEXT NOT NULL,
    "photo" TEXT,
    "rating" INTEGER NOT NULL DEFAULT 5,
    "text" TEXT NOT NULL,
    "time" TEXT,
    "link" TEXT,
    "isPinned" BOOLEAN NOT NULL DEFAULT false,
    "isHidden" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "google_reviews_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "catalog_items_category_isActive_idx" ON "catalog_items"("category", "isActive");

-- CreateIndex
CREATE INDEX "event_products_eventId_idx" ON "event_products"("eventId");

-- CreateIndex
CREATE INDEX "delivery_logs_orderItemId_idx" ON "delivery_logs"("orderItemId");

-- CreateIndex
CREATE INDEX "delivery_logs_waiterId_idx" ON "delivery_logs"("waiterId");

-- CreateIndex
CREATE INDEX "sheet_sync_queue_status_idx" ON "sheet_sync_queue"("status");

-- CreateIndex
CREATE INDEX "sheet_sync_queue_orderId_idx" ON "sheet_sync_queue"("orderId");

-- CreateIndex
CREATE UNIQUE INDEX "site_content_key_key" ON "site_content"("key");

-- CreateIndex
CREATE INDEX "google_reviews_isHidden_isPinned_idx" ON "google_reviews"("isHidden", "isPinned");

-- CreateIndex
CREATE INDEX "event_zones_eventId_isActive_idx" ON "event_zones"("eventId", "isActive");

-- CreateIndex
CREATE UNIQUE INDEX "events_prefix_key" ON "events"("prefix");

-- CreateIndex
CREATE INDEX "events_venueId_idx" ON "events"("venueId");

-- CreateIndex
CREATE UNIQUE INDEX "orders_idempotencyKey_key" ON "orders"("idempotencyKey");

-- CreateIndex
CREATE INDEX "orders_status_expiresAt_idx" ON "orders"("status", "expiresAt");

-- AddForeignKey
ALTER TABLE "events" ADD CONSTRAINT "events_venueId_fkey" FOREIGN KEY ("venueId") REFERENCES "venues"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "event_products" ADD CONSTRAINT "event_products_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "events"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "event_products" ADD CONSTRAINT "event_products_catalogItemId_fkey" FOREIGN KEY ("catalogItemId") REFERENCES "catalog_items"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "order_items" ADD CONSTRAINT "order_items_productId_fkey" FOREIGN KEY ("productId") REFERENCES "event_products"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "delivery_logs" ADD CONSTRAINT "delivery_logs_orderItemId_fkey" FOREIGN KEY ("orderItemId") REFERENCES "order_items"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "delivery_logs" ADD CONSTRAINT "delivery_logs_waiterId_fkey" FOREIGN KEY ("waiterId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

