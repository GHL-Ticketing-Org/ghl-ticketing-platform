-- Migration: event_payment_access_rules
-- Reglas de pago y acceso configurables por evento.
-- allowFullPayment: habilita Pago Total (100%).
-- allowCustomPayment + minCustomPaymentPercent: habilita Pago Personalizado
--   con un porcentaje mínimo configurable (por defecto 20%).
-- allowSplitPayment: habilita Adelanto en 2 partes (50%).
-- requireSecurityScan: si es false, Seguridad no valida el ticket y el Mozo
--   se convierte en el único filtro de acceso.

ALTER TABLE "events"
  ADD COLUMN IF NOT EXISTS "allowFullPayment" BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS "allowCustomPayment" BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS "minCustomPaymentPercent" INTEGER NOT NULL DEFAULT 20,
  ADD COLUMN IF NOT EXISTS "allowSplitPayment" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "requireSecurityScan" BOOLEAN NOT NULL DEFAULT true;
