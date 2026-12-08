-- Migration: add_payment_plan_and_balance
-- Pagos parciales (50%): plan de pago y monto efectivamente cobrado.
-- Los QRs solo se generan al completar el saldo final.

-- Nuevo estado para órdenes con adelanto del 50% cobrado.
ALTER TYPE "OrderStatus" ADD VALUE IF NOT EXISTS 'PENDING_BALANCE';

-- Columnas de control de pagos parciales.
ALTER TABLE "orders"
  ADD COLUMN IF NOT EXISTS "paymentPlan" TEXT NOT NULL DEFAULT 'FULL',
  ADD COLUMN IF NOT EXISTS "amountPaid" DECIMAL(10,2) NOT NULL DEFAULT 0;

-- Backfill: las órdenes ya pagadas tienen cubierto el total real.
UPDATE "orders"
SET "amountPaid" = "total"
WHERE "status" = 'PAID' AND "amountPaid" = 0;
