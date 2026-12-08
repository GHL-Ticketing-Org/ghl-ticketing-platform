-- Migration: event_accounting_validation
-- requireAccountingValidation: si es false, la orden no requiere el paso de
-- validación de contabilidad. El admin/coordinador confirma el pago
-- directamente desde el detalle de la orden.

ALTER TABLE "events"
  ADD COLUMN IF NOT EXISTS "requireAccountingValidation" BOOLEAN NOT NULL DEFAULT true;
