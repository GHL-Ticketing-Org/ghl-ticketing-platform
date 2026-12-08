-- Código de descuento público por evento.
-- No reemplaza al código de colaborador: son llaves independientes.

CREATE TYPE "DiscountType" AS ENUM ('PERCENTAGE', 'FIXED');
CREATE TYPE "DiscountAppliesTo" AS ENUM ('TICKETS', 'ITEMS', 'BOTH');

ALTER TABLE "events"
    ADD COLUMN "discountCode" TEXT,
    ADD COLUMN "discountType" "DiscountType",
    ADD COLUMN "discountValue" DECIMAL(10,2),
    ADD COLUMN "discountAppliesTo" "DiscountAppliesTo" NOT NULL DEFAULT 'BOTH';

-- Snapshot del descuento aplicado a cada orden (auditoría).
ALTER TABLE "orders"
    ADD COLUMN "discountCode" TEXT,
    ADD COLUMN "discountType" "DiscountType",
    ADD COLUMN "discountValue" DECIMAL(10,2),
    ADD COLUMN "discountAmount" DECIMAL(10,2) NOT NULL DEFAULT 0;
