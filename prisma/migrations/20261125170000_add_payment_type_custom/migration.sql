-- Migration: add_payment_type_custom
-- Tipo de pago elegido en checkout: FULL (100%), HALF (50%) o CUSTOM.
-- initialPaymentAmount guarda el monto acordado para el primer pago, de modo
-- que el saldo pendiente sea exacto incluso con montos personalizados.
-- Los QRs se generan al crear la orden y se envían al confirmar el pago,
-- aunque el pago sea parcial.

ALTER TABLE "orders"
  ADD COLUMN IF NOT EXISTS "paymentType" TEXT NOT NULL DEFAULT 'FULL',
  ADD COLUMN IF NOT EXISTS "initialPaymentAmount" DECIMAL(10, 2);

-- Backfill desde el plan de pago legado.
UPDATE "orders"
SET "paymentType" = CASE
  WHEN "paymentPlan" = 'HALF' THEN 'HALF'
  WHEN "paymentPlan" = 'CUSTOM' THEN 'CUSTOM'
  ELSE 'FULL'
END;

-- Backfill del monto inicial acordado.
UPDATE "orders"
SET "initialPaymentAmount" = CASE
  WHEN "paymentType" = 'HALF' THEN ROUND("total" / 2, 2)
  WHEN "paymentType" = 'CUSTOM' AND "amountPaid" > 0 THEN "amountPaid"
  ELSE NULL
END;
